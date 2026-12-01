import type { AppProps } from '../os/registry';
import { Storefront } from './Jotazon';

export default function Marina(props: AppProps) {
  return <Storefront {...props} store="marina" />;
}
