export type RequestTicket = { readonly isLatest: () => boolean };

export function createLatestRequest() {
  let latest = 0;

  return {
    begin: (): RequestTicket => {
      latest += 1;

      const ticket = latest;

      return { isLatest: () => ticket === latest };
    },
    supersede: () => {
      latest += 1;
    },
  };
}
