import { redirect } from "next/navigation";

/** The old Shop All page no longer exists — the shop home page IS the
 *  shop now. Anything linking here lands on the feed instead. */
export default function ShopAllPage() {
  redirect("/shop");
}
