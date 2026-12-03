import { getDefaultLocale } from "@repo/internationalization/utils";
import { getBrand } from "@repo/next-config/brand";
import type { MetadataRoute } from "next";

/** The light theme's background (`--background`) as a plain hex: manifests do not take `oklch`. */
const THEME_BACKGROUND = "#fbfaf9";

export default function manifest(): MetadataRoute.Manifest {
    const { name } = getBrand();
    return {
        name,
        short_name: name,
        start_url: `/${getDefaultLocale()}/boards`,
        scope: "/",
        display: "standalone",
        background_color: THEME_BACKGROUND,
        theme_color: THEME_BACKGROUND,
        icons: [
            { src: "/apple-icon.png", sizes: "192x192", type: "image/png" },
        ],
    };
}
