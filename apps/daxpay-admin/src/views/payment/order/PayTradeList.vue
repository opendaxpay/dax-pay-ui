<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { TradeStatusTag } from '@daxpay/ui-biz/components/trade-status-tag';
  import { ALLOC_PROGRESS_TAG_COLOR, FUND_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { buildExportFileName, confirmExport } from '@daxpay/ui-biz/utils/export-download';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { appOptionLoader } from '#/api/payment/merchant/mch-app-info.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { PayTradeApi, type PayTradeQuery, type PayTradeResult } from '#/api/payment/order/pay-trade.api';
  import { APP, BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import { useOrderLabels } from './composables/useOrderLabels';

  defineOptions({ name: 'PayTradeList' });

  const { hasPermission } = usePermission();
  const { message } = useMessage();

  // 操作列只剩"查看", 基准宽度收窄(仍按界面语言补偿, 避免外语文案被裁)
  const actionColumnWidth = useActionColumnWidth(100);
  const router = useRouter();
  const route = useRoute();

  // 列表编码字段展示名(支付通道/支付渠道)
  const { channelLabel, providerLabel } = useOrderLabels();

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  // 查询条件
  const queryForm = ref<PayTradeQuery>({});
  // 导出中标记(服务端为内存生成, 期间禁用按钮防重复提交)
  const exporting = ref(false);

  // 导出当前查询条件下的数据(时间列由后端按当前用户时区格式化)
  async function handleExport() {
    // 重操作, 先二次确认并复核当前条件的数据量
    if (!(await confirmExport(pageConfig.value.total))) {
      return;
    }
    exporting.value = true;
    // 失败提示已由 downloadExportFile 统一弹出, 此处只复位按钮状态
    await PayTradeApi.exportExcel(queryForm.value, {
      fileName: buildExportFileName($t('payment.order.trade.title'), {
        start: queryForm.value.createTimeStart,
        end: queryForm.value.createTimeEnd,
      }),
      failedText: $t('payment.order.action.exportFailed'),
    }).finally(() => {
      exporting.value = false;
    });
  }

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<PayTradeResult[]>([]);

  // 资金状态下拉（含 cancel）
  const statusOptions = computed(() =>
    ['init', 'processing', 'success', 'fail', 'close', 'cancel'].map((v) => ({
      label: $t(`payment.order.fundStatus.${v}`),
      value: v,
    })),
  );

  // 交易形态下拉（与 PayTradeTypeEnum 已落地形态对齐）
  const tradeTypeOptions = computed(() =>
    ['normal', 'gateway'].map((v) => ({
      label: $t(`payment.order.tradeType.${v}`),
      value: v,
    })),
  );

  // 分账状态下拉(仅分账订单有值, null 非分账单不参与筛选)
  const allocStatusOptions = computed(() =>
    ['none', 'unsupported', 'processing', 'allocated', 'finished', 'done'].map((v) => ({
      label: $t(`payment.order.allocStatus.${v}`),
      value: v,
    })),
  );

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'tradeNo',
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      type: 'string',
      field: 'outOrderNo',
      name: $t('payment.order.field.outOrderNo'),
      placeholder: $t('payment.order.placeholder.outOrderNo'),
    },
    {
      // 商户
      type: 'merchant',
      field: 'mchNo',
      name: $t('payment.order.field.merchant'),
    },
    {
      type: APP,
      field: 'appId',
      name: $t('payment.order.field.app'),
      appMchNo: queryForm.value.mchNo,
      disabled: !queryForm.value.mchNo,
    },
    {
      type: 'list',
      field: 'status',
      name: $t('payment.order.field.fundStatus'),
      selectList: statusOptions.value,
    },
    {
      type: 'list',
      field: 'tradeType',
      name: $t('payment.order.field.tradeType'),
      selectList: tradeTypeOptions.value,
    },
    {
      type: 'list',
      field: 'allocStatus',
      name: $t('payment.order.field.allocStatus'),
      selectList: allocStatusOptions.value,
    },
    {
      type: 'string',
      field: 'channelMchNo',
      name: $t('payment.order.field.channelMchNo'),
    },
    {
      type: 'date_time_range',
      field: 'createTime',
      name: $t('payment.order.field.createTime'),
      startField: 'createTimeStart',
      endField: 'createTimeEnd',
    },
    {
      type: 'number_range',
      field: 'amount',
      name: $t('payment.order.field.amountRange'),
      startField: 'amountMin',
      endField: 'amountMax',
      precision: 0,
      placeholder: [$t('payment.order.placeholder.amountMin'), $t('payment.order.placeholder.amountMax')],
    },
  ]);

  /**
   * 分页查询
   */
  function queryPage() {
    loading.value = true;
    return PayTradeApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...queryForm.value,
    })
      .then((res) => {
        tableData.value = res.data?.records || [];
        pageConfig.value.total = Number(res.data?.total) || 0;
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  /**
   * 资金状态颜色
   */
  function statusColor(status?: string): string {
    return resolveTagColor(FUND_STATUS_TAG_COLOR, status);
  }

  /**
   * 分账状态颜色
   */
  function allocStatusColor(status?: string): string {
    return resolveTagColor(ALLOC_PROGRESS_TAG_COLOR, status);
  }

  /**
   * 跳转异常订单页处置(警示单标签悬停提示的「去处置」入口, 按交易号预填查询)
   */
  function openAbnormal(row: PayTradeResult) {
    router.push({ path: '/trade/abnormal-order', query: row.tradeNo ? { tradeNo: row.tradeNo } : {} });
  }

  /**
   * 打开支付详情页(订单容器为锚; 交易与订单 1:1, 缺失容器无法成页)
   */
  function openDetail(row: PayTradeResult, tab?: string) {
    if (!row.containerId || !row.tradeType) {
      message.warning($t('payment.order.detail.msg.missingTradeOrder'));
      return;
    }
    // 交易形态归一到普通/网关两类容器(预授权等扩展形态按普通支付容器解析)
    const type = row.tradeType === 'gateway' ? 'gateway' : 'normal';
    router.push({
      path: '/trade/pay-trade/detail',
      query: { type, id: row.containerId, ...(tab ? { tab } : {}) },
    });
  }

  /**
   * 查看详情(默认落概览)
   *
   * 退款/分账/关闭/同步等操作统一在详情页头部处理, 列表不设二次入口
   */
  function handleView(row: PayTradeResult) {
    openDetail(row);
  }

  /**
   * 清除一次性预填参数 tradeNo(消费后清参)
   *
   * 仅在菜单开启 query_sync(页签按 path 记账, meta.fullPathKey=false)时清理:
   * 清参会改变 fullPath, 页签 key 若含 query 会裂出独立页签, 且 keep-alive 实例名变化导致整页重挂(预填丢失);
   * 按 path 记账时页签 key 稳定, 清参只影响地址栏, 组件实例与查询表单保持。
   */
  function clearTradeNoQuery() {
    if (route.meta.fullPathKey !== false || !route.query.tradeNo) {
      return;
    }
    const restQuery = { ...route.query };
    delete restQuery.tradeNo;
    void router.replace({ path: route.path, query: restQuery });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // AI 助手「查看交易」跳转: 按路由携带的交易号预填查询
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
      // 预填只消费一次: 读入后清掉 URL 参数, 避免页签切换/刷新一直带着该筛选条件
      clearTradeNoQuery();
    }
    queryPage();
  });

  // AI 助手动作跳转补充: 同路由 query 变化时(keep-alive 复用组件不再走 onMounted)重新预填并查询
  watch(
    () => route.query.tradeNo,
    (tradeNo) => {
      if (typeof tradeNo === 'string' && tradeNo) {
        queryForm.value.tradeNo = tradeNo;
        pageConfig.value.currentPage = 1;
        clearTradeNoQuery();
        queryPage();
      }
    },
  );
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery
        :app-loader="appOptionLoader"
        :fields="queryFields"
        :merchant-loader="merchantOptionLoader"
        :query-params="queryForm"
        @query="queryPage"
        @reset="resetQuery"
      />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <a-button v-if="hasPermission(PermCodes.Trade.Fund.EXPORT)" :loading="exporting" @click="handleExport">
                {{ $t('payment.order.action.export') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <!-- 编号跳详情: 资金交易号 → 支付详情资金区(?tab=fund) -->
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow>
            <template #default="{ row }">
              <a v-if="row.containerId && row.tradeType" class="vben-link font-mono" @click="openDetail(row, 'fund')">
                {{ row.tradeNo }}
              </a>
              <span v-else class="font-mono">{{ row.tradeNo || '-' }}</span>
            </template>
          </vxe-column>
          <vxe-column field="tradeType" :title="$t('payment.order.field.tradeType')" :min-width="100">
            <template #default="{ row }">
              {{ row.tradeType ? $t(`payment.order.tradeType.${row.tradeType}`) : '-' }}
            </template>
          </vxe-column>
          <vxe-column field="outOrderNo" :title="$t('payment.order.field.outOrderNo')" :min-width="180" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="100" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <vxe-column
            field="postedAmount"
            :title="$t('payment.order.field.postedAmount')"
            :min-width="100"
            align="right"
          >
            <template #default="{ row }">{{ formatAmount(row.postedAmount) }}</template>
          </vxe-column>
          <vxe-column
            field="refundableBalance"
            :title="$t('payment.order.field.refundableBalance')"
            :min-width="100"
            align="right"
          >
            <template #default="{ row }">{{ formatAmount(row.refundableBalance) }}</template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.order.field.fundStatus')" :min-width="140" align="center">
            <template #default="{ row }">
              <!-- 资金状态; 待处理异常单时为警示单标签(图标 + 虚线框), 悬停提示内可「去处置」 -->
              <TradeStatusTag
                :color="statusColor(row.status)"
                :label="$t(`payment.order.fundStatus.${row.status}`)"
                :abnormal-type="row.abnormalType"
              >
                <template v-if="row.abnormalType" #action>
                  <a class="vben-link" @click="openAbnormal(row)">
                    {{ $t('payment.order.abnormalOrder.jumpHandle') }}
                  </a>
                </template>
              </TradeStatusTag>
            </template>
          </vxe-column>
          <!-- 分账状态(仅分账订单有值; unsupported=请求分账但产品不支持已降级) -->
          <vxe-column
            field="allocStatus"
            :title="$t('payment.order.field.allocStatus')"
            :min-width="100"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.allocStatus" :color="allocStatusColor(row.allocStatus)">
                {{ $t(`payment.order.allocStatus.${row.allocStatus}`) }}
              </a-tag>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 支付通道(接入通道, B端机构维度) -->
          <vxe-column field="channel" :title="$t('payment.order.field.channel')" :min-width="110">
            <template #default="{ row }">{{ channelLabel(row.channel) }}</template>
          </vxe-column>
          <!-- 支付渠道(付款钱包, C端维度) -->
          <vxe-column field="provider" :title="$t('payment.order.field.provider')" :min-width="100">
            <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
          </vxe-column>
          <vxe-column
            field="channelMchNo"
            :title="$t('payment.order.field.channelMchNo')"
            :min-width="140"
            show-overflow
          />
          <vxe-column
            field="payTime"
            :title="$t('payment.order.field.payTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <!-- 商户: 名称(号)单行 -->
          <vxe-column field="mchName" :title="$t('payment.order.field.merchant')" :min-width="160">
            <template #default="{ row }">
              <NameNoCell :name="row.mchName" :no="row.mchNo" />
            </template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.order.field.createTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <vxe-column :title="$t('common.operation')" :width="actionColumnWidth" fixed="right" :show-overflow="false">
            <template #default="{ row }">
              <!-- 唯一外部入口: 退款/分账/关闭/同步均在详情页头部操作 -->
              <a-button type="link" size="small" @click="handleView(row)">
                {{ $t('common.view') }}
              </a-button>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="handlePageChange"
        />
      </a-card>
    </div>
  </div>
</template>
