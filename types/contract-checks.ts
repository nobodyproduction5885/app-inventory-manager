import type {Observation, AnalysisResult, ReconcileDecision, Revision, Plan} from './contracts.js';
const unknown:Observation={local_id:'o1',sources:[{image_id:'image_fixture'}],kind:'unknown',candidate:{name:'Unknown component'},markings:[],suggested_tags:[],quantity:{basis:'unknown',amount:null,unit:'each'},uncertainty:['Unreadable']};
const result:AnalysisResult={schema:'inventory.observations/v1',request_id:'request_1',result_id:'result_1',observations:[unknown],coverage_notes:[]};
const decision:ReconcileDecision={observation_id:'observation_1',action:'new_lot',quantity:null,unit:'each'};
const revision:Revision={dataset_id:'dataset',epoch:'epoch',revision:0,schema_version:1,demo:false};
const plan:Plan={schema:'inventory.reconciliation/v1',id:'plan',digest:'hash',expected:revision,operations:[],preview:[],staged:true};
// @ts-expect-error physical quantity is a decimal string, not a floating-point JSON number
const numericQuantity:Observation['quantity']={basis:'exact',amount:0.1,unit:'m'};
// @ts-expect-error no model-proposed automatic stock action is admitted
const automatic:ReconcileDecision={observation_id:'o',action:'auto_commit'};
// @ts-expect-error protocol versions must be recognized
const badVersion:AnalysisResult={...result,schema:'inventory.observations/v99'};
void [result,decision,revision,plan,numericQuantity,automatic,badVersion];
