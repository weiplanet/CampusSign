import { redirect } from "next/navigation";

export default async function MediaLibraryPage() {
  redirect("/studio/campaigns?view=library");
}
