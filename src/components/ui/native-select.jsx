import {cn} from '@/lib/utils';

export function NativeSelect({className,...props}){
  return <select data-slot="native-select" className={cn('flex h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1.5 text-base transition-[border-color,box-shadow] outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30',className)} {...props}/>;
}
