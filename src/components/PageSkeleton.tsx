/**
 * What a screen shows the moment you tap it, while its data loads: the page
 * title and a few empty cards in the bento layout. Used by every loading.tsx,
 * so a tap always answers at once instead of freezing until the server is done.
 */
export function PageSkeleton({ title = true }: { title?: boolean }) {
  const block = "rounded-[22px] border border-line/70 bg-surface";
  return (
    <div role="status" aria-label="Loading" className="skeleton">
      {title && (
        <>
          <div className="h-8 w-48 rounded-lg bg-surface-2" />
          <div className="mt-3 h-4 w-72 max-w-full rounded bg-surface" />
        </>
      )}
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
        <div className={`${block} col-span-2 h-56 rounded-[28px] lg:col-span-8`} />
        <div className={`${block} col-span-2 h-56 lg:col-span-4`} />
        <div className={`${block} h-32 lg:col-span-4`} />
        <div className={`${block} h-32 lg:col-span-4`} />
        <div className={`${block} col-span-2 h-32 lg:col-span-4`} />
      </div>
    </div>
  );
}
