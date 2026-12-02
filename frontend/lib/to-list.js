/** API list responses are either a plain array or a DRF page ({ results }). Always return an array. */
export const toList = (data) => (Array.isArray(data) ? data : data?.results ?? []);
