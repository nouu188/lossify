import { backstageAlbum } from "@/texts/en/pictures/album"
import { camera } from "@/texts/en/pictures/camera"
import { pictures } from "@/texts/en/pictures/pictures"
import { sort } from "@/texts/en/pictures/sort"

const texts = { pictures, sort, camera, backstageAlbum }

export type PicturesTexts = typeof texts
export default texts
