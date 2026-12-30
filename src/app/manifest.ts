import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Apex Scholar Arena",
    short_name: "Apex Scholar",
    description:
      "Live interactive online classes, daily 50-question SSC CGL practice quiz, and proctored CBT mock exams across India.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#060B18",
    theme_color: "#2B4EFF",
    orientation: "portrait-primary",
    categories: ["education"],
    icons: [
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/icon",
        sizes: "32x32",
        type: "image/png",
      },
    ],
  };
}
