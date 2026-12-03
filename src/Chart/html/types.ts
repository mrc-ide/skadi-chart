import { CurrFlags as PrevFlags, CurrOutput as PrevOutput } from "../axes/types"
import { Prettify, XY } from "@/types"
import { Html } from "./Html"
import { ChartType } from "../axes/types"



export type CurrFlags = {
  hasElement: boolean
} & PrevFlags
export type DefaultCurrFlags<PFlags extends PrevFlags> = Prettify<
  {
    hasElement: false
  } & PFlags
>
type AllMethods = keyof Html<any, any>
type Method<M extends AllMethods> = M



type BlockIfNoElem<Flags extends CurrFlags> =
  Flags["hasElement"] extends false ? Method<"startData"> : ""
type MethodsToRemove<Flags extends CurrFlags> = 
  | BlockIfNoElem<Flags>

export type This<CType extends ChartType, Flags extends CurrFlags> =
  Omit<Html<CType, Flags>, MethodsToRemove<Flags>>



export type SingleRange = { start: number, end: number }
export type Rect = XY<SingleRange>
export type Bounds = {
  width: number,
  height: number,
  margin: Rect,
}



export type CurrState = {
  id: string,
  getHtmlId: (key: string) => string,
  element: HTMLDivElement,
  bounds: Bounds,
  clipPathBounds: Bounds,
}

export type CurrOutput = {
  baseState: CurrState
} & PrevOutput
