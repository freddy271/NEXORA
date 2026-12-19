import { redirect } from "next/navigation";

// The proxy sends visitors to /login or /dashboard; this is a fallback.
export default function Home() {
  redirect("/dashboard");
}
