import type { AppProps } from '../os/registry';
import { Storefront } from './Jotazon';

export default function Motors(props: AppProps) {
  return <Storefront {...props} store="motors" />;
}
