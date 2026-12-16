/** The Gymo wordmark: "Gym" with the weight plate as the "o" (drawn by scripts/render-brand.mjs). */
export function Wordmark({ size = 40, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className={`wordmark${light ? ' wordmark-light' : ''}`} style={{ fontSize: size }} role="img" aria-label="Gymo">
      <span aria-hidden="true">Gym</span>
      <img src="/brand/plate.svg" alt="" aria-hidden="true" width={size * 0.62} height={size * 0.62} />
    </span>
  );
}
