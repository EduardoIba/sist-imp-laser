import { calculateBudgetLine, scaledDecimal } from './budgetDecimals.js';
export function validatePurchase(quantity, input, pending) {
  if (!/^\d+$/.test(quantity) || Number(quantity) <= 0)
    return { error: 'Informe uma quantidade inteira maior que zero.' };
  if (Number(quantity) > pending) return { error: 'Quantidade superior ao saldo a comprar.' };
  const price = input.trim().replace(',', '.');
  const value = scaledDecimal(price, 6);
  if (value == null || value <= 0n || value >= 10n ** 18n)
    return {
      error:
        'Informe um valor unitário positivo menor que um trilhão, com até seis casas decimais.',
    };
  return { price, total: calculateBudgetLine(quantity, price) };
}

export function latestLoad() {
  let sequence = 0;
  return () => {
    const current = ++sequence;
    return () => current === sequence;
  };
}
export async function submitPurchase(lock, send, reload) {
  if (lock.current) return;
  lock.current = true;
  try {
    const id = await send();
    if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
      throw Error('Resposta incompleta');
    const result = { saved: true, message: 'Compra registrada com sucesso!' };
    try {
      await reload();
    } catch {
      result.stale = true;
    }
    return result;
  } catch (e) {
    const uncertain = !['42501', 'P0001', '22P02', '22003'].includes(e.code);
    return {
      error: uncertain
        ? 'Resultado incerto. Repita a mesma operação para verificar a compra.'
        : e.message,
      uncertain,
    };
  } finally {
    lock.current = false;
  }
}
