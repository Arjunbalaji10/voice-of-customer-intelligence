import type { Metadata } from "next";
import "./globals.css";
import "./typography.css";

export const metadata: Metadata = {
  title: "Customer Intelligence | Portfolio Project",
  description: "Portfolio Project for research and educational purposes. Not affiliated with Urban Company.",
  icons: { icon: "/uc-monogram.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const defaultAppearance=process.env.VOC_HOSTED_APP==="true"?"dark":"light";
  return <html lang="en" data-default-appearance={defaultAppearance} data-theme={defaultAppearance} data-appearance={defaultAppearance} suppressHydrationWarning><head><link rel="preload" href="/fonts/inter-variable.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/><link rel="preload" href="/fonts/ibm-plex-sans-variable.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/><script dangerouslySetInnerHTML={{__html:`try{var p=localStorage.getItem('voc-appearance');p=p==='dark'||p==='system'||p==='light'?p:'${defaultAppearance}';document.documentElement.dataset.appearance=p;document.documentElement.dataset.theme=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;}catch(e){document.documentElement.dataset.appearance='${defaultAppearance}';document.documentElement.dataset.theme='${defaultAppearance}';}`}}/></head><body>{children}</body></html>;
}
