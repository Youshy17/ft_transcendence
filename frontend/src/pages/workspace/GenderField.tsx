import type { UseFormRegisterReturn } from 'react-hook-form';
import { AccountField } from '../../components/account/AccountField';
import { whoCanPlay } from '../../components/dashboard/dashboardModel';

// Who may play. Players are checked when they create, are invited to or ask to join a team.
export function GenderField({ register, id, error }: { register: UseFormRegisterReturn; id: string; error?: string }) {
  return (
    <AccountField id={id} label="Who can play" hint="Men's take male players, women's female players. You can change it while the tournament is a draft." error={error}>
      {(attributes) => (
        <select {...register} {...attributes}>
          <option value="" disabled>Choose who can play</option>
          {(['mixed', 'men', 'women'] as const).map((value) => <option key={value} value={value}>{whoCanPlay[value]}</option>)}
        </select>
      )}
    </AccountField>
  );
}
