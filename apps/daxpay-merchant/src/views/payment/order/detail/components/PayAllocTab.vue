<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import type { AllocDetailResult, AllocOrderResult } from '#/api/payment/order/alloc-order.api';

  import { computed, ref, watch } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { ALLOC_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { formatRatioPercent } from '@daxpay/ui-biz/utils/alloc-ratio';

  import { AllocGroupApi } from '#/api/payment/global/alloc-group/alloc-group.api';
  import { AllocOrderApi } from '#/api/payment/order/alloc-order.api';

  import { amountText, statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayAllocTab' });

  /**
   * 支付详情 · 分账(分账记录列表; 发起/完结入口只在头部保留一处)
   *
   * 列表展示分账单类型(分账单/完结单)、分账组与分账金额;
   * 明细(接收方 + 金额 + 比例)按行懒加载(详情接口含明细), 避免首屏多发请求。
   */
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

  // 分账单类型展示名(空值按分账单, 兼容存量单次分账数据)
  function allocTypeLabel(allocType?: string): string {
    return allocType === 'finish' ? $t('payment.order.alloc.typeFinish') : $t('payment.order.alloc.typeAlloc');
  }

  // 空态事实句: 产品不支持分账 / 未发起分账
  const emptyText = computed(() =>
    props.detail.allocStatus === 'unsupported'
      ? $t('payment.order.detail.alloc.emptyUnsupported')
      : $t('payment.order.detail.alloc.emptyNone'),
  );

  // 分账组名称(按 groupId 反查一次, 失败/无权限时回退组ID)
  const groupNames = ref<Record<string, string>>({});

  /**
   * 解析分账组名称(仅按组分账的行有 groupId; 同一组只查一次)
   */
  function resolveGroupNames(list: AllocOrderResult[]) {
    const pending = [
      ...new Set(
        list.map((row) => row.groupId).filter((groupId): groupId is string => !!groupId && !groupNames.value[groupId]),
      ),
    ];
    for (const groupId of pending) {
      AllocGroupApi.getById(groupId)
        .then((res) => {
          const name = res.data?.name;
          // 失败或名称为空时保留空串占位, 展示层回退组ID
          groupNames.value = { ...groupNames.value, [groupId]: name ?? '' };
        })
        .catch(() => {
          groupNames.value = { ...groupNames.value, [groupId]: '' };
        });
    }
  }

  // 分账组展示名(空=手工分账无组, 未解析到名称时回退组ID)
  function groupText(groupId?: string): string {
    if (!groupId) {
      return '-';
    }
    return groupNames.value[groupId] || groupId;
  }

  // 明细展开态(单行展开, 明细懒加载)
  const expandedKey = ref<string>();
  const detailLoading = ref(false);
  const detailMap = ref<Record<string, AllocDetailResult[]>>({});

  /**
   * 行标识(主键优先, 缺失时用分账单号; 都缺失返回空串不参与展开)
   */
  function allocKey(alloc: AllocOrderResult): string {
    return alloc.id ?? alloc.allocNo ?? '';
  }

  /**
   * 展开/收起分账明细(首次展开按 getById 拉取含明细的详情)
   */
  function toggleDetail(alloc: AllocOrderResult) {
    const key = allocKey(alloc);
    if (!key) {
      return;
    }
    if (expandedKey.value === key) {
      expandedKey.value = undefined;
      return;
    }
    expandedKey.value = key;
    if (detailMap.value[key] || !alloc.id) {
      return;
    }
    detailLoading.value = true;
    AllocOrderApi.getById(alloc.id)
      .then((res) => {
        detailMap.value = { ...detailMap.value, [key]: res.data?.details ?? [] };
      })
      .catch(() => {
        detailMap.value = { ...detailMap.value, [key]: [] };
      })
      .finally(() => {
        detailLoading.value = false;
      });
  }

  // 分账记录变化(刷新/切换订单)时补全分账组名称
  watch(
    allocs,
    (list) => {
      resolveGroupNames(list);
    },
    { immediate: true },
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
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.alloc.typeLabel') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.alloc.groupLabel') }}</th>
              <th class="py-2 pr-4 text-right font-medium">{{ $t('payment.order.detail.alloc.colAmount') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.allocStatus') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.title') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.field.finishTime') }}</th>
              <th class="py-2 font-medium">{{ $t('payment.order.alloc.detailToggle') }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(alloc, index) in allocs" :key="alloc.id ?? index">
              <tr class="border-b border-gray-50 dark:border-gray-500/20">
                <td class="py-2 pr-4 font-mono text-xs">{{ alloc.allocNo || '-' }}</td>
                <td class="py-2 pr-4 font-mono text-xs">{{ alloc.bizAllocNo || '-' }}</td>
                <td class="py-2 pr-4">{{ allocTypeLabel(alloc.allocType) }}</td>
                <td class="py-2 pr-4">{{ groupText(alloc.groupId) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums">¥{{ amountText(alloc.amount) }}</td>
                <td class="py-2 pr-4">
                  <a-tag :color="allocStatusColor(alloc.status)">
                    {{ statusLabel('payment.order.alloc.status.', alloc.status) }}
                  </a-tag>
                </td>
                <td class="py-2 pr-4">{{ alloc.title || '-' }}</td>
                <td class="py-2 pr-4 tabular-nums">{{ formatDateTime(alloc.finishTime) || '-' }}</td>
                <td class="py-2">
                  <a-button type="link" size="small" @click="toggleDetail(alloc)">
                    {{ $t('payment.order.alloc.detailToggle') }}
                  </a-button>
                </td>
              </tr>
              <!-- 明细展开行: 接收方 + 金额 + 比例(按组分账记录比例快照, 手填金额为空) -->
              <tr v-if="expandedKey === allocKey(alloc)" class="bg-muted/40">
                <td :colspan="9" class="px-4 py-3">
                  <a-spin :spinning="detailLoading">
                    <table v-if="(detailMap[allocKey(alloc)] ?? []).length > 0" class="w-full text-sm">
                      <thead>
                        <tr class="text-left text-xs text-muted-foreground">
                          <th class="py-1 pr-4 font-medium">{{ $t('payment.order.field.receiverType') }}</th>
                          <th class="py-1 pr-4 font-medium">{{ $t('payment.order.field.receiverAccount') }}</th>
                          <th class="py-1 pr-4 text-right font-medium">{{ $t('payment.order.field.amount') }}</th>
                          <th class="py-1 pr-4 text-center font-medium">{{ $t('payment.order.alloc.ratioLabel') }}</th>
                          <th class="py-1 font-medium">{{ $t('payment.order.alloc.detailResultLabel') }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="(item, itemIndex) in detailMap[allocKey(alloc)]"
                          :key="itemIndex"
                          class="border-t border-gray-100 dark:border-gray-500/30"
                        >
                          <td class="py-1 pr-4">{{ statusLabel('payment.order.receiverType.', item.receiverType) }}</td>
                          <td class="py-1 pr-4 font-mono text-xs">{{ item.receiverAccount || '-' }}</td>
                          <td class="py-1 pr-4 text-right tabular-nums">¥{{ amountText(item.amount) }}</td>
                          <td class="py-1 pr-4 text-center">{{ formatRatioPercent(item.ratio) }}</td>
                          <td class="py-1">
                            <a-tag :color="allocStatusColor(item.result)">
                              {{ statusLabel('payment.order.alloc.detailResult.', item.result) }}
                            </a-tag>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    <DetailEmpty v-else :text="$t('payment.order.detail.alloc.detailEmpty')" />
                  </a-spin>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <DetailEmpty v-else :text="emptyText" />
    </DetailSection>
  </div>
</template>
