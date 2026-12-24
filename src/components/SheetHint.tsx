import { useGuide } from '../guide'

/** The guide's words inside a window, which covers the usual bar. */
export default function SheetHint({ text }: { text?: string | null }) {
  const { step } = useGuide()
  const shown = text === undefined ? (step?.sheet ? step.text : null) : text
  if (!shown) return null
  return <p className="mx-3 mt-3 px-4 py-2.5 rounded-2xl bg-[#103d39] text-white text-sm font-semibold shrink-0" role="status">{shown}</p>
}
