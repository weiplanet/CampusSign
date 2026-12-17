import Image from "next/image";
import { workspaceInitials } from "@/lib/workspace-settings";

export function WorkspaceMark({ name, logo }: { name: string; logo: string | null }) {
  return <span className="workspace-mark" aria-hidden="true">
    {logo ? <Image src={logo} alt="" unoptimized width={64} height={64} /> : workspaceInitials(name)}
  </span>;
}
