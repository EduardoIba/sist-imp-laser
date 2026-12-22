import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchInvoiceXml } from './provider.mjs';

const key = '1'.repeat(44);
const xml = '<nfeProc>original</nfeProc>';
const document = () => Response.json({ type: 'NFE', format: 'XML', data: xml });

test('usa o XML armazenado no fornecedor antes de iniciar uma consulta paga', async () => {
  const source = await fetchInvoiceXml(key, 'teste', async (url, options) => {
    assert.equal(url, `https://api.meudanfe.com.br/v2/fd/get/xml/${key}`);
    assert.equal(options.method, 'GET');
    assert.equal(options.headers['Api-Key'], 'teste');
    assert.equal(options.redirect, 'error');
    return document();
  });
  assert.equal(source, xml);
});

test('aguarda os estados pendentes e baixa o XML quando a busca conclui', async () => {
  const methods = [];
  const delays = [];
  const statuses = ['WAITING', 'SEARCHING', 'OK'];
  const source = await fetchInvoiceXml(
    key,
    'teste',
    async (_, { method }) => {
      methods.push(method);
      if (methods.length === 1) return new Response(null, { status: 404 });
      if (method === 'GET')
        return methods.length < 5 ? new Response(null, { status: 404 }) : document();
      return Response.json({ value: key, type: 'NFE', status: statuses.shift() });
    },
    async (ms) => delays.push(ms),
    async () => true,
  );
  assert.equal(source, xml);
  assert.deepEqual(methods, ['GET', 'PUT', 'GET', 'GET', 'GET']);
  assert.deepEqual(delays, [2000, 2000, 2000]);
});

test('interrompe consultas pendentes após três chamadas e rejeita resposta inválida', async () => {
  let calls = 0;
  let sends = 0;
  await assert.rejects(
    fetchInvoiceXml(
      key,
      'teste',
      async (_, { method }) => {
        if (method === 'GET') {
          calls++;
          return new Response(null, { status: 404 });
        }
        sends++;
        return Response.json({ value: key, type: 'NFE', status: 'WAITING' });
      },
      async () => {},
      async () => true,
    ),
    /indisponível/,
  );
  assert.equal(calls, 4);
  assert.equal(sends, 1);
  await assert.rejects(
    fetchInvoiceXml(key, 'teste', async () =>
      Response.json({ type: 'NFE', format: 'XML', data: 123 }),
    ),
    /indisponível/,
  );
});
