import { useState } from 'react';

// The picture inside an account button. The letters only show while it is unknown, or when it cannot be loaded.
export function AccountPicture({ url, letters }: { url: string | undefined; letters: string }) {
  const [failed, setFailed] = useState<string>();
  return url && url !== failed ? <img src={url} alt="" onError={() => setFailed(url)} /> : letters;
}
