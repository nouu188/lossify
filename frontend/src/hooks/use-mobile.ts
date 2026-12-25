import { useMediaQuery } from "@/hooks/use-media-query"

/** Phones: below Tailwind's `md`. */
export const useIsMobile = () => useMediaQuery("(max-width: 767px)")
