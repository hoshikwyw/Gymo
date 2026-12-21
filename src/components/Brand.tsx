/** The Gymo logo, side by side: the hexagon "G" (drawn by scripts/render-brand.mjs) and the name. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size }} role="img" aria-label="Gymo">
      <img src="/brand/logo.svg" alt="" aria-hidden="true" width={820} height={860} />
      <span aria-hidden="true">Gymo</span>
    </span>
  );
}
