-- =============================================================================
-- Finance: invoices and estimates (with line items), payments received and
-- expenses, plus an aggregate overview function.
--
-- Depends on 20261219000000_foundation.sql, 20261219100000_billing.sql
-- (public.workspace_plan) and 20261219110000_core_modules.sql (companies,
-- contacts, projects, public.can_write_workspace, public.set_updated_at).
--
-- Design notes
-- * Invoices and estimates share one table (`kind`) and one line-item table,
--   so converting an estimate to an invoice is a copy, not a migration.
-- * Totals are always derived in the database: a BEFORE trigger recomputes
--   subtotal, tax, total and amount paid from line items and payments, so a
--   client can never store a total that does not match its lines.
-- * Invoice payment status (sent / partial / paid) follows the payments.
--   "Overdue" is not stored; it is an open invoice past its due date.
-- * Plan gating (src/lib/billing/plans.ts): invoices and estimates need the
--   "invoices" feature (Pro and above). Expenses and payments are on every
--   plan. After a downgrade, existing invoices stay readable and deletable,
--   and payments can still be recorded against them.
-- * Single currency per workspace for now (USD default); totals assume it.
-- * Every table gets explicit grants: some Supabase projects no longer grant
--   new public tables to API roles by default.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Invoices and estimates
-- ---------------------------------------------------------------------------
create table public.invoices (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind         text not null check (kind in ('invoice', 'estimate')),
  -- Assigned by trigger when omitted (INV-0001, EST-0001, ...).
  number       text not null check (char_length(btrim(number)) between 1 and 40),
  status       text not null default 'draft',
  company_id   uuid,  -- client
  contact_id   uuid,  -- billing contact
  project_id   uuid,
  estimate_id  uuid,  -- the estimate an invoice was created from
  issue_date   date not null default current_date,
  -- Invoices: payment due date. Estimates: valid until.
  due_date     date,
  currency     char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  discount     numeric(14, 2) not null default 0 check (discount >= 0),
  -- Derived (see invoices_compute): never trust values sent by clients.
  subtotal     numeric(14, 2) not null default 0,
  tax_total    numeric(14, 2) not null default 0,
  total        numeric(14, 2) not null default 0 check (total >= 0),
  amount_paid  numeric(14, 2) not null default 0 check (amount_paid >= 0),
  notes        text check (char_length(notes) <= 5000),
  terms        text check (char_length(terms) <= 5000),
  sent_at      timestamptz,
  paid_at      timestamptz,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id),
  unique (workspace_id, kind, number),
  check (
    (kind = 'invoice'  and status in ('draft', 'sent', 'partial', 'paid', 'void'))
    or (kind = 'estimate' and status in ('draft', 'sent', 'accepted', 'declined', 'invoiced'))
  ),
  check (due_date is null or due_date >= issue_date),
  check (kind = 'invoice' or estimate_id is null),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id),
  foreign key (contact_id, workspace_id)
    references public.contacts (id, workspace_id) on delete set null (contact_id),
  foreign key (project_id, workspace_id)
    references public.projects (id, workspace_id) on delete set null (project_id),
  foreign key (estimate_id, workspace_id)
    references public.invoices (id, workspace_id) on delete set null (estimate_id)
);
create index invoices_workspace_kind_idx on public.invoices (workspace_id, kind, issue_date desc);
create index invoices_open_idx on public.invoices (workspace_id, due_date)
  where kind = 'invoice' and status in ('sent', 'partial');
create index invoices_company_idx on public.invoices (company_id);
create index invoices_contact_idx on public.invoices (contact_id);
create index invoices_project_idx on public.invoices (project_id);
create index invoices_estimate_idx on public.invoices (estimate_id);

create table public.invoice_items (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  invoice_id   uuid not null,
  position     integer not null default 0,
  description  text not null check (char_length(btrim(description)) between 1 and 500),
  quantity     numeric(12, 3) not null default 1 check (quantity > 0 and quantity <= 1000000000),
  unit_price   numeric(14, 2) not null default 0 check (unit_price >= 0),
  -- Percent, e.g. 8.25.
  tax_rate     numeric(5, 2) not null default 0 check (tax_rate between 0 and 100),
  amount       numeric(14, 2) generated always as (round(quantity * unit_price, 2)) stored,
  created_at   timestamptz not null default now(),
  foreign key (invoice_id, workspace_id)
    references public.invoices (id, workspace_id) on delete cascade
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

-- ---------------------------------------------------------------------------
-- Payments received (income). Optionally applied to an invoice.
-- ---------------------------------------------------------------------------
create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  invoice_id   uuid,
  company_id   uuid,  -- who paid; defaults to the invoice's client
  amount       numeric(14, 2) not null check (amount > 0 and amount <= 999999999999),
  currency     char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  received_on  date not null default current_date,
  method       text not null default 'bank_transfer'
               check (method in ('bank_transfer', 'card', 'cash', 'check', 'paypal', 'stripe', 'other')),
  reference    text check (char_length(reference) <= 200),
  notes        text check (char_length(notes) <= 2000),
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Deleting an invoice keeps the money received and unlinks it.
  foreign key (invoice_id, workspace_id)
    references public.invoices (id, workspace_id) on delete set null (invoice_id),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id)
);
create index payments_workspace_date_idx on public.payments (workspace_id, received_on desc);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_company_idx on public.payments (company_id);

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces (id) on delete cascade,
  spent_on       date not null default current_date,
  amount         numeric(14, 2) not null check (amount > 0 and amount <= 999999999999),
  currency       char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  category       text not null default 'other'
                 check (category in (
                   'advertising', 'software', 'office', 'rent', 'utilities', 'travel', 'meals',
                   'payroll', 'contractors', 'professional_services', 'equipment', 'insurance',
                   'taxes', 'bank_fees', 'other')),
  description    text not null check (char_length(btrim(description)) between 1 and 300),
  vendor         text check (char_length(vendor) <= 200),
  payment_method text check (payment_method in ('bank_transfer', 'card', 'cash', 'check', 'paypal', 'stripe', 'other')),
  project_id     uuid,  -- cost of a project
  notes          text check (char_length(notes) <= 2000),
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (project_id, workspace_id)
    references public.projects (id, workspace_id) on delete set null (project_id)
);
create index expenses_workspace_date_idx on public.expenses (workspace_id, spent_on desc);
create index expenses_workspace_category_idx on public.expenses (workspace_id, category);
create index expenses_project_idx on public.expenses (project_id);

-- ---------------------------------------------------------------------------
-- Derived invoice fields
-- ---------------------------------------------------------------------------

-- Recomputes totals, payment status and timestamps on every write. Runs as
-- owner so it can read items and payments regardless of the caller's plan.
create or replace function public.invoices_compute()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subtotal numeric(14, 2);
  v_tax      numeric(14, 2);
  v_paid     numeric(14, 2);
  v_next     integer;
  v_prefix   text;
begin
  if tg_op = 'UPDATE' and new.kind is distinct from old.kind then
    raise exception 'The type of a finance document cannot be changed' using errcode = '23514';
  end if;

  -- Number: next in sequence per workspace and kind when not provided.
  if new.number is null or btrim(new.number) = '' then
    v_prefix := case new.kind when 'invoice' then 'INV-' else 'EST-' end;
    perform pg_advisory_xact_lock(hashtext('invoice_number:' || new.workspace_id::text || ':' || new.kind));
    select coalesce(max(substring(number from '^' || v_prefix || '(\d{1,9})$')::integer), 0) + 1
      into v_next
      from public.invoices
     where workspace_id = new.workspace_id and kind = new.kind;
    new.number := v_prefix || lpad(v_next::text, 4, '0');
  else
    new.number := btrim(new.number);
  end if;

  if tg_op = 'INSERT' then
    v_subtotal := 0; v_tax := 0; v_paid := 0;
  else
    select coalesce(sum(amount), 0), coalesce(sum(round(amount * tax_rate / 100, 2)), 0)
      into v_subtotal, v_tax
      from public.invoice_items where invoice_id = new.id;
    select coalesce(sum(amount), 0) into v_paid
      from public.payments where invoice_id = new.id;
  end if;

  new.subtotal    := v_subtotal;
  new.tax_total   := v_tax;
  new.amount_paid := v_paid;
  -- A new row has no lines yet, so the discount is checked once lines exist.
  if tg_op = 'UPDATE' and new.discount > v_subtotal + v_tax then
    raise exception 'Discount cannot be more than the subtotal plus tax' using errcode = '23514';
  end if;
  new.total := greatest(v_subtotal + v_tax - new.discount, 0);

  if new.kind = 'invoice' then
    if new.status = 'void' then
      if v_paid > 0 then
        raise exception 'Remove the payments on this invoice before voiding it' using errcode = '23514';
      end if;
    elsif new.status <> 'draft' or v_paid > 0 then
      -- Issued (or paid while still a draft): status follows the money.
      new.status := case
        when new.total > 0 and v_paid >= new.total then 'paid'
        when v_paid > 0 then 'partial'
        else 'sent'
      end;
    end if;
    new.paid_at := case when new.status = 'paid' then coalesce(new.paid_at, now()) else null end;
  end if;

  if new.status = 'draft' then
    new.sent_at := null;
  else
    new.sent_at := coalesce(new.sent_at, now());
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
create trigger invoices_compute before insert or update on public.invoices
  for each row execute function public.invoices_compute();

-- Re-run the computation on an invoice after its items or payments change.
create or replace function public.invoices_touch(p_invoice_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.invoices set updated_at = now() where id = p_invoice_id;
$$;

create or replace function public.invoice_items_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- save_invoice() replaces all lines and recomputes once at the end.
  if current_setting('nexora.invoice_bulk_write', true) = 'on' then
    return null;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.invoices_touch(old.invoice_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.invoice_id is distinct from old.invoice_id) then
    perform public.invoices_touch(new.invoice_id);
  end if;
  return null;
end;
$$;
create trigger invoice_items_after_change after insert or update or delete on public.invoice_items
  for each row execute function public.invoice_items_after_change();

-- Payments: only on issued invoices, never more than the balance due.
create or replace function public.payments_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.invoices%rowtype;
  other_paid numeric(14, 2);
begin
  if new.invoice_id is not null then
    select * into inv from public.invoices
     where id = new.invoice_id and workspace_id = new.workspace_id
     for update;
    if not found then
      return new;  -- the foreign key reports it
    end if;
    if inv.kind <> 'invoice' then
      raise exception 'Payments can only be applied to invoices' using errcode = '23514';
    end if;
    if inv.status = 'void' then
      raise exception 'This invoice is void' using errcode = '23514';
    end if;
    select coalesce(sum(amount), 0) into other_paid
      from public.payments
     where invoice_id = new.invoice_id and (tg_op = 'INSERT' or id <> new.id);
    if other_paid + new.amount > inv.total then
      raise exception 'Payment is more than the balance due' using errcode = '23514', hint = 'overpayment';
    end if;
    new.company_id := coalesce(new.company_id, inv.company_id);
    new.currency := inv.currency;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
create trigger payments_before_write before insert or update on public.payments
  for each row execute function public.payments_before_write();

create or replace function public.payments_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.invoice_id is not null then
    perform public.invoices_touch(old.invoice_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.invoice_id is not null
     and (tg_op = 'INSERT' or new.invoice_id is distinct from old.invoice_id or new.amount <> old.amount) then
    perform public.invoices_touch(new.invoice_id);
  end if;
  return null;
end;
$$;
create trigger payments_after_change after insert or update or delete on public.payments
  for each row execute function public.payments_after_change();

create trigger expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- save_invoice: create or update an invoice/estimate and replace its line
-- items in one transaction. Runs as the caller, so RLS applies to every row.
-- p_fields keys: number, status, company_id, contact_id, project_id,
--   estimate_id, issue_date, due_date, discount, notes, terms
-- p_items: [{ description, quantity, unit_price, tax_rate }]
-- ---------------------------------------------------------------------------
create or replace function public.save_invoice(
  p_workspace_id uuid,
  p_id uuid,
  p_kind text,
  p_fields jsonb,
  p_items jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'Invalid line items' using errcode = '22023';
  end if;
  perform set_config('nexora.invoice_bulk_write', 'on', true);

  if p_id is null then
    insert into public.invoices (
      workspace_id, kind, number, status, company_id, contact_id, project_id, estimate_id,
      issue_date, due_date, discount, notes, terms
    ) values (
      p_workspace_id, p_kind,
      nullif(p_fields ->> 'number', ''),
      coalesce(p_fields ->> 'status', 'draft'),
      (p_fields ->> 'company_id')::uuid,
      (p_fields ->> 'contact_id')::uuid,
      (p_fields ->> 'project_id')::uuid,
      (p_fields ->> 'estimate_id')::uuid,
      coalesce((p_fields ->> 'issue_date')::date, current_date),
      (p_fields ->> 'due_date')::date,
      coalesce((p_fields ->> 'discount')::numeric, 0),
      p_fields ->> 'notes',
      p_fields ->> 'terms'
    )
    returning id into v_id;
  else
    update public.invoices set
      number      = coalesce(nullif(p_fields ->> 'number', ''), number),
      company_id  = (p_fields ->> 'company_id')::uuid,
      contact_id  = (p_fields ->> 'contact_id')::uuid,
      project_id  = (p_fields ->> 'project_id')::uuid,
      issue_date  = coalesce((p_fields ->> 'issue_date')::date, issue_date),
      due_date    = (p_fields ->> 'due_date')::date,
      discount    = coalesce((p_fields ->> 'discount')::numeric, 0),
      notes       = p_fields ->> 'notes',
      terms       = p_fields ->> 'terms'
    where id = p_id and workspace_id = p_workspace_id and kind = p_kind
    returning id into v_id;
    if v_id is null then
      raise exception 'Not found' using errcode = 'P0002';
    end if;
    delete from public.invoice_items where invoice_id = v_id;
  end if;

  insert into public.invoice_items (workspace_id, invoice_id, position, description, quantity, unit_price, tax_rate)
  select p_workspace_id, v_id, (i.ord - 1)::integer,
         i.item ->> 'description',
         coalesce((i.item ->> 'quantity')::numeric, 1),
         coalesce((i.item ->> 'unit_price')::numeric, 0),
         coalesce((i.item ->> 'tax_rate')::numeric, 0)
  from jsonb_array_elements(p_items) with ordinality as i(item, ord);

  -- Recompute once; the discount is validated against the final totals.
  perform set_config('nexora.invoice_bulk_write', 'off', true);
  update public.invoices set updated_at = now() where id = v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- finance_overview: aggregates for the Finance overview and dashboard.
-- Runs as the caller (RLS applies). Month boundaries use the database date.
-- ---------------------------------------------------------------------------
create or replace function public.finance_overview(p_workspace_id uuid, p_months integer default 12)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with bounds as (
    select date_trunc('month', current_date)::date as this_month,
           (date_trunc('month', current_date) - interval '1 month')::date as last_month,
           date_trunc('year', current_date)::date as this_year,
           (date_trunc('month', current_date) - make_interval(months => greatest(least(p_months, 36), 1) - 1))::date as series_start
  ),
  pay as (
    select received_on, amount from public.payments, bounds
     where workspace_id = p_workspace_id and received_on >= least(series_start, this_year, last_month)
  ),
  exp as (
    select spent_on, amount, category from public.expenses, bounds
     where workspace_id = p_workspace_id and spent_on >= least(series_start, this_year, last_month)
  ),
  open_inv as (
    select total - amount_paid as balance, due_date
      from public.invoices
     where workspace_id = p_workspace_id and kind = 'invoice' and status in ('sent', 'partial')
  ),
  months as (
    select generate_series(series_start, this_month, interval '1 month')::date as month from bounds
  )
  select jsonb_build_object(
    'income_this_month',   (select coalesce(sum(amount), 0) from pay, bounds where received_on >= this_month),
    'income_last_month',   (select coalesce(sum(amount), 0) from pay, bounds where received_on >= last_month and received_on < this_month),
    'income_ytd',          (select coalesce(sum(amount), 0) from pay, bounds where received_on >= this_year),
    'expenses_this_month', (select coalesce(sum(amount), 0) from exp, bounds where spent_on >= this_month),
    'expenses_last_month', (select coalesce(sum(amount), 0) from exp, bounds where spent_on >= last_month and spent_on < this_month),
    'expenses_ytd',        (select coalesce(sum(amount), 0) from exp, bounds where spent_on >= this_year),
    'outstanding_total',   (select coalesce(sum(balance), 0) from open_inv),
    'outstanding_count',   (select count(*) from open_inv),
    'overdue_total',       (select coalesce(sum(balance), 0) from open_inv where due_date < current_date),
    'overdue_count',       (select count(*) from open_inv where due_date < current_date),
    'open_estimates_total', (select coalesce(sum(total), 0) from public.invoices
                              where workspace_id = p_workspace_id and kind = 'estimate' and status = 'sent'),
    'open_estimates_count', (select count(*) from public.invoices
                              where workspace_id = p_workspace_id and kind = 'estimate' and status = 'sent'),
    'monthly', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'month', to_char(m.month, 'YYYY-MM-DD'),
               'income', (select coalesce(sum(amount), 0) from pay
                           where received_on >= m.month and received_on < (m.month + interval '1 month')),
               'expenses', (select coalesce(sum(amount), 0) from exp
                             where spent_on >= m.month and spent_on < (m.month + interval '1 month'))
             ) order by m.month), '[]'::jsonb)
      from months m
    ),
    'expenses_by_category_ytd', (
      select coalesce(jsonb_agg(jsonb_build_object('category', category, 'amount', amount) order by amount desc), '[]'::jsonb)
      from (select category, sum(amount) as amount from exp, bounds where spent_on >= this_year group by category) c
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.invoices      enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments      enable row level security;
alter table public.expenses      enable row level security;

-- Invoices and line items: writing needs a paid plan ("invoices" feature).
do $$
declare
  t text;
begin
  foreach t in array array['invoices', 'invoice_items']
  loop
    execute format(
      'create policy "%1$s_select" on public.%1$I for select to authenticated
         using (public.is_workspace_member(workspace_id))', t);
    execute format(
      'create policy "%1$s_insert" on public.%1$I for insert to authenticated
         with check (public.can_write_workspace(workspace_id)
                     and public.workspace_plan(workspace_id) <> ''free'')', t);
    execute format(
      'create policy "%1$s_update" on public.%1$I for update to authenticated
         using (public.can_write_workspace(workspace_id))
         with check (public.can_write_workspace(workspace_id)
                     and public.workspace_plan(workspace_id) <> ''free'')', t);
    execute format(
      'create policy "%1$s_delete" on public.%1$I for delete to authenticated
         using (public.can_write_workspace(workspace_id))', t);
  end loop;
end;
$$;

-- Payments and expenses: every plan.
do $$
declare
  t text;
begin
  foreach t in array array['payments', 'expenses']
  loop
    execute format(
      'create policy "%1$s_select" on public.%1$I for select to authenticated
         using (public.is_workspace_member(workspace_id))', t);
    execute format(
      'create policy "%1$s_insert" on public.%1$I for insert to authenticated
         with check (public.can_write_workspace(workspace_id))', t);
    execute format(
      'create policy "%1$s_update" on public.%1$I for update to authenticated
         using (public.can_write_workspace(workspace_id))
         with check (public.can_write_workspace(workspace_id))', t);
    execute format(
      'create policy "%1$s_delete" on public.%1$I for delete to authenticated
         using (public.can_write_workspace(workspace_id))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges (explicit; anon gets nothing)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.invoices, public.invoice_items, public.payments, public.expenses
  to authenticated;
grant all on
  public.invoices, public.invoice_items, public.payments, public.expenses
  to service_role;
revoke all on
  public.invoices, public.invoice_items, public.payments, public.expenses
  from anon;

revoke execute on function public.invoices_touch(uuid) from public, anon, authenticated;
revoke execute on function public.invoices_compute() from public, anon, authenticated;
revoke execute on function public.invoice_items_after_change() from public, anon, authenticated;
revoke execute on function public.payments_before_write() from public, anon, authenticated;
revoke execute on function public.payments_after_change() from public, anon, authenticated;

revoke execute on function public.save_invoice(uuid, uuid, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_invoice(uuid, uuid, text, jsonb, jsonb) to authenticated, service_role;
revoke execute on function public.finance_overview(uuid, integer) from public, anon;
grant execute on function public.finance_overview(uuid, integer) to authenticated, service_role;
