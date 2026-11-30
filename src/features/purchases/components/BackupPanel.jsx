import React, { useState } from 'react';
import { BACKUP_KEY, RESET_BACKUP_KEY, downloadJson } from '../../../shared/data/storage.js';

export default function BackupPanel({ db, cloud = false }) {
  const [feedback, setFeedback] = useState('');
  function previousBackup() {
    try {
      const raw =
        localStorage.getItem(db.resetBackupKey || RESET_BACKUP_KEY) ||
        localStorage.getItem(BACKUP_KEY);
      if (!raw) {
        setFeedback(
          'Não há backup da limpeza anterior neste navegador. Você pode baixar o backup atual.',
        );
        return;
      }
      downloadJson('import-laser-backup-antes-da-limpeza.json', JSON.parse(raw));
      setFeedback('Backup anterior preparado para download.');
    } catch {
      setFeedback('Não foi possível acessar o backup neste navegador.');
    }
  }
  return (
    <details className="mt-6 text-sm [&>summary]:cursor-pointer [&>summary]:text-[#53647c]">
      <summary>Backup de segurança</summary>
      <p className="text-sm text-[#7c899c]">
        {cloud
          ? 'Baixe uma cópia dos dados de Compras disponíveis nesta sessão.'
          : 'A limpeza solicitada preserva uma cópia anterior neste navegador. Baixe o backup para guardá-lo também em arquivo. Os cadastros e as configurações continuam na base atual.'}
      </p>
      <div className="flex flex-wrap gap-2.5">
        {!cloud && (
          <button
            className="cursor-pointer rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] disabled:cursor-not-allowed disabled:opacity-50"
            onClick={previousBackup}
          >
            Baixar backup anterior à limpeza
          </button>
        )}
        <button
          className="cursor-pointer rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => downloadJson('import-laser-backup-atual.json', db)}
        >
          Baixar backup atual
        </button>
      </div>
      {feedback && (
        <p role="status" className="text-sm text-[#7c899c]">
          {feedback}
        </p>
      )}
    </details>
  );
}
