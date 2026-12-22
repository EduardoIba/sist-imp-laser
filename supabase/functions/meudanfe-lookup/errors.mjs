const messages = {
  F0801: 'O destinatário da NF-e difere da empresa selecionada. Confira a empresa ativa.',
  F0802: 'Fornecedor não cadastrado. Confira o CNPJ do emitente.',
  F0803: 'Fornecedor inativo. Solicite a revisão do cadastro.',
  F0804: 'O CNPJ do emitente difere da chave da NF-e.',
  F0805: 'Estrutura ou valores do XML incompatíveis. Confira o arquivo original.',
  F0806: 'Documento incompleto. Confira os dados da nota, os itens e o protocolo.',
  F0807: 'Chave inválida ou divergente do documento ou do protocolo.',
  F0808: 'O protocolo não indica autorização de uso da NF-e.',
  F0812: 'Item sem número. Solicite o XML completo ao fornecedor.',
  F0813: 'Número de item inválido. Confira o XML original.',
  F0814: 'Número de item repetido. Confira o XML original.',
  F0815: 'Numeração de item conflitante ou ambígua. Confira o XML original.',
  42501: 'Seu perfil não tem permissão para esta operação na empresa selecionada.',
  session: 'Sessão indisponível. Entre novamente.',
  external: 'Não foi possível obter o XML. Aguarde ou use a importação manual.',
  pending: 'Consulta em andamento ou com resultado incerto. Aguarde antes de verificar o acervo.',
  cooldown: 'Chave consultada recentemente. Aguarde cinco minutos.',
  rate_limited: 'Limite de consultas atingido. Aguarde ou use uma alternativa.',
  config: 'MeuDanfe ainda não configurado.',
};
export function fiscalFailure(reason) {
  const code = reason?.code;
  if (typeof code === 'string' && Object.hasOwn(messages, code))
    return { code, error: messages[code] };
  const reference =
    typeof reason?.reference === 'string' &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(reason.reference)
      ? reason.reference
      : crypto.randomUUID();
  return {
    code: 'internal',
    reference,
    error: 'Falha interna ao processar a nota. Informe ao suporte a referência ' + reference + '.',
  };
}
export async function fiscalRequest(send) {
  try {
    const result = await send();
    if (result?.code) throw result;
    return result;
  } catch (e) {
    throw new Error(fiscalFailure(e?.status === 401 ? { code: 'session' } : e).error);
  }
}
