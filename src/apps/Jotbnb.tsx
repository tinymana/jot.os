import type { AppProps } from '../os/registry';
import { Storefront } from './Jotazon';

export default function Jotbnb(props: AppProps) {
  return <Storefront {...props} store="jotbnb" />;
}
