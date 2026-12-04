import Image from "next/image";
import { withBasePath } from "../data/site";

export function ProjectMark({ src }: { readonly src: string }) {
  return <Image className="project-mark" src={withBasePath(src)} alt="" width={96} height={96} unoptimized />;
}
