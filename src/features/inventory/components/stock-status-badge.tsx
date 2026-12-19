import { OptionBadge } from "../../shared/components/option-badge";
import { STOCK_STATUS, type StockStatus } from "../options";

export function StockStatusBadge({ status, active = true }: { status: StockStatus; active?: boolean }) {
  if (!active) return <OptionBadge option={{ label: "Archived", tone: "neutral" }} dot={false} />;
  return <OptionBadge option={STOCK_STATUS.get(status)} />;
}
