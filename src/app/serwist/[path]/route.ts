import { createSerwistRoute } from "@serwist/turbopack";

const { generateStaticParams, GET } = createSerwistRoute({
  swSrc: "src/app/sw.ts",
  useNativeEsbuild: true,
  additionalPrecacheEntries: [{ url: "/~offline", revision: "1" }],
});

export { generateStaticParams, GET };
