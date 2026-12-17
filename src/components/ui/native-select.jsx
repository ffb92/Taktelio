import {cn} from '@/lib/utils';

export function NativeSelect({className,...props}){
  return <select data-slot="native-select" className={cn('flex h-10 w-full min-w-0 rounded-[0.55rem] border border-input bg-card px-3 py-1.5 text-base transition-[border-color,box-shadow] outline-none hover:border-primary/35 focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30',className)} {...props}/>;
}
