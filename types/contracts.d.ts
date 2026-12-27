/** Inventory Manager v1: product contracts, not organization-wide accepted standards. */
export type Revision = {dataset_id:string;epoch:string;revision:number;schema_version:number;demo:boolean};
export type QuantityBasis = 'exact'|'lower_bound'|'estimate'|'unknown';
export type Unit = 'each'|'pair'|'set'|'m'|'cm'|'mm'|'g'|'kg'|'mg'|'ml'|'l';
export type Availability = 'available'|'installed'|'reserved'|'unavailable'|'unknown';
export type Condition = 'unknown'|'untested'|'working'|'damaged'|'unusable';
export interface Observation {
 local_id:string; sources:{image_id:string;region?:[number,number,number,number]}[];
 kind:'object'|'group'|'unknown'|'printed_image';
 candidate:{name:string;manufacturer?:string;model?:string;serial?:string;basis?:string};
 markings:string[];suggested_tags:string[];
 quantity:{basis:QuantityBasis;amount:string|null;unit:Unit;explanation?:string};
 uncertainty:string[];suggested_existing_ids?:string[];confidence?:number;
}
export interface AnalysisResult {schema:'inventory.observations/v1';request_id:string;result_id:string;observations:Observation[];coverage_notes:string[];}
export interface ReconcileDecision {observation_id:string;action:'match'|'new_individual'|'new_lot'|'defer'|'ignore';item_id?:string;name?:string;quantity?:string|null;unit?:Unit;tags?:string[];condition?:Condition;availability?:Availability;location_id?:string|null;reason?:string;confirm_different?:boolean;}
export interface Plan {schema:'inventory.reconciliation/v1';id:string;digest:string;expected:Revision;operations:unknown[];preview:unknown;staged:boolean;}
export interface Receipt {schema:'inventory.receipt/v1';operation_id:string;request_id:string;source:Revision;changes:unknown[];created_at:string;replayed?:boolean;}
export interface StockProjection {schema:'inventory.stock/v1';producer:string;source:Revision;as_of:string;coverage:{kind:'partial'|'complete-for-declared-scope';scope:unknown};items:unknown[];digest:string;}
