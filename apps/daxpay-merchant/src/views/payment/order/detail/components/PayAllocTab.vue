<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { ALLOC_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';

  import { amountText, statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayAllocTab' });

  /** 支付详情 · 分账(分账记录列表; 发起入口只在头部保留一处) */
  const props = defineProps<{ detail: PayOrderView }>();

  // 分账分节权限
  const hasAlloc = computed(() => props.detail.permittedSections.includes('alloc'));

  const allocs = computed(() => props.detail.allocs ?? []);

  // 笔数提示
  const hint = computed(() => $t('payment.order.detail.alloc.count', { count: allocs.value.length }));

  // 分账状态标签颜色(执行状态: processing/success/partial/fail)
  function allocStatusColor(status?: string): string {
    return resolveTagColor(ALLOC_STATUS_TAG_COLOR, status);
  }

  // 空态事实句: 产品不支持分账 / 未发起分账
  const emptyText = computed(() =>
    props.detail.allocStatus === 'unsupported'
      ? $t('payment.order.detail.alloc.emptyUnsupported')
      : $t('payment.order.detail.alloc.emptyNone'),
  );
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailEmpty v-if="!hasAlloc" :text="$t('payment.order.detail.alloc.noPermission')" />
    <DetailSection v-else :title="$t('payment.order.detail.alloc.title')" :hint="hint">
      <div v-if="allocs.length > 0" class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-gray-100 text-left text-xs text-muted-foreground dark:border-gray-500/30">
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.allocNo') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.bizAllocNo') }}</th>
              <th class="py-2 pr-4 text-right font-medium">{{ $t('payment.order.detail.alloc.colAmount') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.allocStatus') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.title') }}</th>
              <th class="py-2 font-medium">{{ $t('payment.order.field.finishTime') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(alloc, index) in allocs"
              :key="alloc.id ?? index"
              class="border-b border-gray-50 dark:border-gray-500/20"
            >
              <td class="py-2 pr-4 font-mono text-xs">{{ alloc.allocNo || '-' }}</td>
              <td class="py-2 pr-4 font-mono text-xs">{{ alloc.bizAllocNo || '-' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums">¥{{ amountText(alloc.amount) }}</td>
              <td class="py-2 pr-4">
                <a-tag :color="allocStatusColor(alloc.status)">
                  {{ statusLabel('payment.order.alloc.status.', alloc.status) }}
                </a-tag>
              </td>
              <td class="py-2 pr-4">{{ alloc.title || '-' }}</td>
              <td class="py-2 tabular-nums">{{ formatDateTime(alloc.finishTime) || '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <DetailEmpty v-else :text="emptyText" />
    </DetailSection>
  </div>
</template>
