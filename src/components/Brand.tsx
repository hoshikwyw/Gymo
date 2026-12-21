/** The Gymo logo, side by side: the glass hexagon "G" (made by scripts/render-brand.mjs) and the name. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size }} role="img" aria-label="Gymo">
      <img src="/brand/logo.webp" alt="" aria-hidden="true" width={320} height={360} />
      <span aria-hidden="true">Gymo</span>
    </span>
  );
}
