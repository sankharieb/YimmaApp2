export type ProviderExecutionResultStatus =
  | "PLANNED"
  | "PREPARED"
  | "EXECUTED"
  | "NORMALIZED"
  | "FAILED"
  | "CANCELLED"
  | "MOCKED";

export interface ProviderAdapterInterfaceApi {
  registerProviderAdapter(adapter: object): object;
  listProviderAdapters(): object[];
  getProviderAdapter(adapterId: string): object;
  executeWithAdapter(providerExecutionPlan: object, renderRequest: object, options?: object): Promise<object>;
  validateProviderExecutionResult(result: object): object;
  explainProviderExecution(providerExecutionResultId: string): object;
}
