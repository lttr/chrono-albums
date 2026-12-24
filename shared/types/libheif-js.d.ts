/** The part of the package that the app uses; it ships no types for it. */
declare module "libheif-js/wasm-bundle.js" {
  interface HeifImage {
    /** `$$.ptr` is the address that the raw functions take. */
    handle: { $$: { ptr: number } }
    get_width: () => number
    get_height: () => number
    is_primary: () => boolean
    /** Fill `data` with RGBA; the callback gets `null` when decoding fails. */
    display: (
      target: { data: Uint8ClampedArray; width: number; height: number },
      callback: (result: { data: Uint8ClampedArray } | null) => void,
    ) => void
    free: () => void
  }

  class HeifDecoder {
    decoder: unknown
    decode(file: Uint8Array): HeifImage[]
  }

  // Functions that return an error struct take its address first
  const libheif: {
    HeifDecoder: typeof HeifDecoder
    heif_context_free: (context: unknown) => void
    HEAPU8: Uint8Array
    HEAPU32: Uint32Array
    _malloc: (size: number) => number
    _free: (address: number) => void
    _heif_image_handle_get_raw_color_profile_size: (handle: number) => number
    _heif_image_handle_get_raw_color_profile: (
      error: number,
      handle: number,
      target: number,
    ) => void
    _heif_image_handle_get_number_of_metadata_blocks: (
      handle: number,
      type: number,
    ) => number
    _heif_image_handle_get_list_of_metadata_block_IDs: (
      handle: number,
      type: number,
      ids: number,
      count: number,
    ) => number
    _heif_image_handle_get_metadata_size: (handle: number, id: number) => number
    _heif_image_handle_get_metadata: (
      error: number,
      handle: number,
      id: number,
      target: number,
    ) => void
  }
  export default libheif
}
