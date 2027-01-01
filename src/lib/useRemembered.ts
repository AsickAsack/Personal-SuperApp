import { useEffect, useState } from "react";

const remembered = new WeakMap<object, Map<string, unknown>>();

/**
 * useState와 같지만 화면을 떠났다 돌아오면 마지막 값으로 시작한다. 저장소에서 다시 읽는 동안 비어 보이지 않게 한다.
 * 값은 owner(저장소)에 매이므로 공간마다 따로이고, 앱을 끄면 사라진다. 돌아온 뒤에는 꼭 다시 읽어 맞춘다.
 * 잠글 수 있는 내용(메모)에는 쓰지 않는다. 떠난 사이 잠긴 것이 잠깐 보일 수 있다.
 */
export function useRemembered<T>(owner: object, key: string, initial: T) {
  const state = useState<T>(() => (remembered.get(owner)?.get(key) as T | undefined) ?? initial);
  const [value] = state;
  useEffect(() => {
    if (!remembered.has(owner)) remembered.set(owner, new Map());
    remembered.get(owner)!.set(key, value);
  }, [owner, key, value]);
  return state;
}
