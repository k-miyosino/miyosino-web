import { useSyncExternalStore } from 'react';
import { OperationId } from '@/shared/permissions/opsOperations';
import { currentOperations } from './opsMenu';

// 役割は JWT から読む。サーバーで書き出すとき（localStorage がない）は何も持っていないとみなす
const subscribe = () => () => {};
const readOperations = () => currentOperations().join(',');
const nothing = () => '';

/** ログイン中の人が、その操作を使えるかを答える関数 */
export function useCan(): (id: OperationId) => boolean {
  const operationIds = useSyncExternalStore(subscribe, readOperations, nothing);
  return (id) => operationIds.split(',').includes(id);
}
