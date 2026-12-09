import { Button } from '@/components/ui/button.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';

const cardClassName =
  'min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:p-4';
const fieldClassName = 'grid min-w-0 gap-[7px] text-xs font-semibold text-[#435b7c]';
const primaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#146fe5] bg-[#146fe5] px-4 py-[11px] font-semibold text-white hover:bg-[#0e5fc9]';

export default function SellerAccountForm({
  sellerAccounts,
  salespeople,
  sellerUser,
  setSellerUser,
  salespersonId,
  setSalespersonId,
  busy,
  linkSeller,
}) {
  return (
    <form
      className={`${cardClassName} col-span-5 grid w-full content-start grid-cols-2 gap-4 max-[1023px]:col-span-1 max-[1023px]:gap-3`}
      onSubmit={linkSeller}
    >
      <div className="col-span-full flex min-w-0 items-start gap-3">
        <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-[#eaf2ff] text-[11px] font-bold text-[#146fe5]">
          04
        </span>
        <div>
          <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
            Vincular conta de vendedor
          </h2>
          <p className="text-xs leading-6 text-[#65758d]">
            Associe o login ao cadastro usado nas solicitações.
          </p>
        </div>
      </div>
      <label className={fieldClassName}>
        <span>Conta</span>
        <SelectField
          className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
          required
          value={sellerUser}
          onChange={(event) => setSellerUser(event.target.value)}
        >
          <option value="">Selecione</option>
          {sellerAccounts.map((row) => (
            <option key={row.user_id} value={row.user_id}>
              {row.full_name}
            </option>
          ))}
        </SelectField>
      </label>
      <label className={fieldClassName}>
        <span>Cadastro</span>
        <SelectField
          className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
          required
          value={salespersonId}
          onChange={(event) => setSalespersonId(event.target.value)}
        >
          <option value="">Selecione</option>
          {salespeople.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </SelectField>
      </label>
      <Button
        className={`${primaryButtonClassName} col-span-full`}
        disabled={busy || !sellerUser || !salespersonId}
      >
        Vincular
      </Button>
    </form>
  );
}
