import { cn } from "@/lib/utils";

/** Profile photo with an initial fallback. Works in server and client components. */
export function PersonAvatar({
  name,
  photoUrl,
  className,
  fallbackClassName = "bg-orange-100 text-orange-700",
}: {
  name: string;
  photoUrl: string | null | undefined;
  className?: string;
  fallbackClassName?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold",
        !photoUrl && fallbackClassName,
        className
      )}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}
