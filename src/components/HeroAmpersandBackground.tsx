import React from "react";
import Image from "next/image";

/**
 * Fondo decorativo de los heros ("Nosotros", "Testimonios"): el "&" caligráfico del logo como marca de agua animada
 * (entrada igual que el texto y destello dorado; ver `.amp-*` en globals.css).
 * Ocupa todo el ancho de la pantalla (no solo el contenedor del texto) y no intercepta clics.
 *
 * size: "lg" para heros altos (Nosotros), "md" para heros más bajos (Testimonios) y que el "&" no se corte.
 */
const SIZES = {
  lg: {
    box: "top-1/2 w-[95vw] sm:w-[55vw] lg:w-[42vw] max-w-[620px]",
    sizes: "(max-width: 640px) 95vw, 42vw",
  },
  md: {
    box: "top-[56%] w-[80vw] sm:w-[40vw] lg:w-[30vw] max-w-[420px]",
    sizes: "(max-width: 640px) 80vw, 30vw",
  },
} as const;

export function HeroAmpersandBackground({ size = "lg" }: { size?: keyof typeof SIZES }) {
  const { box, sizes } = SIZES[size];
  return (
    <div
      aria-hidden="true"
      className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-screen overflow-hidden pointer-events-none select-none z-0"
    >
      {/* Posición: centrado en móvil, desplazado hacia el centro-derecha en pantallas grandes */}
      <div className={`absolute ${box} -translate-y-1/2 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-[8%] lg:right-[16%] aspect-[962/897]`}>
        {/* Misma entrada que el texto del hero (sube y aparece) */}
        <div className="animate-fade-up absolute inset-0 [mask-image:linear-gradient(to_left,black_55%,rgba(0,0,0,0.35)_100%)]">
          {/* "&" caligráfico del logo */}
          <div className="amp-mark absolute inset-0">
            <Image src="/images/logo/eip-ampersand.png" alt="" fill priority sizes={sizes} className="object-contain" />
          </div>
          {/* Destello dorado que recorre los trazos */}
          <div className="absolute inset-0 opacity-40">
            <div className="amp-shimmer absolute inset-0" />
          </div>
        </div>
      </div>

      {/* Fundido inferior hacia la siguiente sección */}
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#0D0D0D]" />
    </div>
  );
}
