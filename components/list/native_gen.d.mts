export type PaginationInput={total?:number;current?:number;pageSize?:number;position?:string};
export type Input={length:number;pagination:PaginationInput|false;paginationCurrent:number;paginationSize:number;grid?:Record<string,number>;currentBreakpoint?:string};
export type Plan={current:number;pageSize:number;total:number;position:string;indices:number[];colStyle:Record<string,string>|null};
export function prepareList(input:Input):Plan;
