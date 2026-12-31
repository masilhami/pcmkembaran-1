import type { Metadata } from "next";
import type { ReactNode } from "react";

const radioUrl = "https://www.pcmkembaran.com/radio";
const imageUrl = "https://www.pcmkembaran.com/images/radio-preview.png";
const title = "Radio Berkemajuan | PCM Kembaran";
const description =
  "Dengarkan Radio Berkemajuan PCM Kembaran. Siaran dakwah, kajian Islam, dan inspirasi untuk mencerahkan kehidupan umat.";
const imageAlt = "Radio Berkemajuan, PCM Kembaran — Radio Dakwah Islam";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: radioUrl },
  openGraph: {
    title,
    description,
    url: radioUrl,
    siteName: "PCM Kembaran",
    locale: "id_ID",
    type: "website",
    images: [{ url: imageUrl, width: 1200, height: 630, type: "image/png", alt: imageAlt }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [{ url: imageUrl, alt: imageAlt }],
  },
};

export default function RadioLayout({ children }: { children: ReactNode }) {
  return children;
}
