import { redirect } from 'next/navigation';

export default function RedirectPage() {
  redirect('/entities/vendors?tab=departments');
}
