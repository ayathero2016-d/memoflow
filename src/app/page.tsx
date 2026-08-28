import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/access";

export default async function Home() {
  const user = await getSessionUser();
  redirect(user ? "/dashboard" : "/login");
}