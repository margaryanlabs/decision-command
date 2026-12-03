// Consume exactly one registered request. Retirement clears the registry
// before any late completion can publish, even if its timeout already fired
// or the user returned to the original context (ABA).
export function takeArchiveRequest(registered,controller,timedOut){
 const admitted=registered.delete(controller);
 return admitted&&(!controller.signal.aborted||timedOut===true);
}
