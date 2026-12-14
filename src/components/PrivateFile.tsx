import type { ComponentProps } from "react";
import { usePrivateFile } from "@/hooks/usePrivateFile";

function AuthenticatedImage({ src, alt, ...props }: ComponentProps<"img"> & { src: string }) {
  const url = usePrivateFile(src);
  return <img {...props} alt={alt} src={url} />;
}

/** Previews locais de upload continuam usando blob/data URLs. */
export function FileImage({ src, alt, ...props }: ComponentProps<"img">) {
  return src?.startsWith("/files?")
    ? <AuthenticatedImage {...props} alt={alt} src={src} />
    : <img {...props} alt={alt} src={src} />;
}

function AuthenticatedLink({ href, children, ...props }: ComponentProps<"a"> & { href: string }) {
  const url = usePrivateFile(href);
  return <a {...props} href={url} aria-label={props["aria-label"] ?? "Abrir arquivo"} aria-disabled={!url} onClick={(event) => {
    if (!url) event.preventDefault();
    props.onClick?.(event);
  }}>{children}</a>;
}

export function FileLink({ href, children, ...props }: ComponentProps<"a">) {
  return href?.startsWith("/files?")
    ? <AuthenticatedLink {...props} href={href}>{children}</AuthenticatedLink>
    : <a {...props} href={href}>{children}</a>;
}
