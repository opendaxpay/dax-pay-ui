<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useContextScope } from '@daxpay/ui-biz/hooks/useContextScope';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { ComplaintApi, type ComplaintResult } from '#/api/payment/order/complaint.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import { useOrderLabels } from './composables/useOrderLabels';

  defineOptions({ name: 'ComplaintList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();
  const route = useRoute();
  const router = useRouter();
  // 支付通道展示名(通道编码 → 10 语种名称, 缺失映射回退原编码)
  const { channelLabel, complaintTypeLabel } = useOrderLabels();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(200);

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const queryForm = ref<Record<string, any>>({});
  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  const tableData = ref<ComplaintResult[]>([]);

  // 统一状态选项(与后端 ComplaintStatusEnum 对齐)
  const statusOptions = computed(() => [
    // 待处理
    { label: $t('payment.order.complaint.status.pending'), value: 'pending' },
    // 处理中
    { label: $t('payment.order.complaint.status.processing'), value: 'processing' },
    // 已完结
    { label: $t('payment.order.complaint.status.finished'), value: 'finished' },
  ]);

  // 投诉平台选项(仅开放支付宝/微信, 抖音平台暂无真实通道 API)
  const platformOptions = computed(() => [
    // 支付宝
    { label: $t('payment.order.complaint.platform.alipay'), value: 'alipay' },
    // 微信
    { label: $t('payment.order.complaint.platform.wechat'), value: 'wechat' },
  ]);

  // 查询字段(商户归属由后端按登录态隔离, 不提供商户筛选)
  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'complaintNo',
      // 平台投诉单号
      name: $t('payment.order.complaint.field.complaintNo'),
      placeholder: $t('payment.order.complaint.placeholder.complaintNo'),
    },
    {
      type: 'string',
      field: 'channelComplaintId',
      // 渠道投诉ID
      name: $t('payment.order.complaint.field.channelComplaintId'),
      placeholder: $t('payment.order.complaint.placeholder.channelComplaintId'),
    },
    {
      type: 'string',
      field: 'tradeNo',
      // 资金交易号
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      type: 'string',
      field: 'appId',
      // 应用编号
      name: $t('payment.order.complaint.field.app'),
      placeholder: $t('common.pleaseInput'),
    },
    {
      type: 'list',
      field: 'platform',
      // 投诉平台
      name: $t('payment.order.complaint.field.platform'),
      selectList: platformOptions.value,
    },
    {
      type: 'list',
      field: 'status',
      // 状态
      name: $t('payment.order.complaint.field.status'),
      selectList: statusOptions.value,
    },
    {
      type: 'list',
      field: 'overdue',
      // 是否超时
      name: $t('payment.order.complaint.field.overdue'),
      selectList: [
        // 已超时
        { label: $t('payment.order.complaint.overdueValue.yes'), value: true },
        // 未超时
        { label: $t('payment.order.complaint.overdueValue.no'), value: false },
      ],
    },
  ]);

  function statusLabel(status?: string): string {
    const hit = statusOptions.value.find((o) => o.value === status);
    return hit ? hit.label : status || '-';
  }

  function statusColor(status?: string): string {
    if (status === 'pending') return 'warning';
    if (status === 'finished') return 'success';
    return 'processing';
  }

  function platformLabel(platform?: string): string {
    const hit = platformOptions.value.find((o) => o.value === platform);
    return hit ? hit.label : platform || '-';
  }

  // 列表行能力判断(列表接口同样逐条下发 abilities)
  function rowHasAbility(row: ComplaintResult, ability: string): boolean {
    return row.abilities?.includes(ability) ?? false;
  }

  // 未完结且通道支持完结时才允许反馈完结
  function canFinish(row: ComplaintResult): boolean {
    return row.status !== 'finished' && rowHasAbility(row, 'FINISH');
  }

  async function queryPage() {
    loading.value = true;
    try {
      const { data } = await ComplaintApi.page({
        ...queryForm.value,
        current: pageConfig.value.currentPage,
        size: pageConfig.value.pageSize,
      });
      tableData.value = data?.records || [];
      pageConfig.value.total = Number(data?.total || 0);
    } finally {
      loading.value = false;
    }
  }

  // 通道商户工作台子页: URL 带 channelMchNo 进入时锁定作用域; 菜单直连行为不变
  const scope = useContextScope({
    routePath: ['/trade/complaint', '/trade/complaint/channel'],
    entryKeys: ['channelMchNo'],
    // 页签标题取通道商户名(工作台磁贴把 channelMchName 带在 URL 上, 缺失时回落编号)
    labelKey: 'channelMchNo',
    nameParams: { channelMchNo: 'channelMchName' },
    queryForm,
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包
  const { active: scopeActive } = scope;

  function resetQuery() {
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  // 查看详情: 跳转独立详情页(静态隐藏路由, 列表状态由页签缓存保留)
  function handleView(row: ComplaintResult) {
    if (!row.id) return;
    router.push({ path: '/trade/complaint/detail', query: { id: row.id } });
  }

  // 反馈完结: 通知通道该投诉已处理完成, 不可撤销
  function handleFinish(row: ComplaintResult) {
    confirm({
      title: $t('payment.order.complaint.confirm.finishTitle'),
      content: $t('payment.order.complaint.confirm.finishContent'),
      okText: $t('payment.order.complaint.confirm.finishOk'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await ComplaintApi.finish(row.id!);
        message.success($t('payment.order.complaint.confirm.finishSuccess'));
        queryPage();
      },
    });
  }

  // 子页锁定对象名(URL 带入的通道商户名 → 名称解析 → 通道商户号)
  const scopeName = computed(() => scope.scopeName('channelMchNo'));

  function handleBack() {
    // 优先回来源工作台; 直接打开子页(无历史)时回通道商户列表兜底
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push({ path: '/mch/channel-merchant' });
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
    // 支付详情/消息页签「查看全部」跳转: 按路由携带的资金交易号预填查询
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
      // 预填只消费一次: 读入后清掉 URL 参数, 避免页签切换/刷新一直带着该筛选条件
      clearTradeNoQuery();
    }
    queryPage();
  });

  // 同路由 query 变化时重新预填并查询(菜单 keep_alive, 复用组件不再走 onMounted)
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
      <template v-if="scopeActive" #title>
        <PageTitleBar back :title="$t('payment.order.complaint.title')" :name="scopeName" @back="handleBack" />
      </template>
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }" />
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column
            field="complaintNo"
            :title="$t('payment.order.complaint.field.complaintNo')"
            :min-width="210"
            show-overflow
          />
          <vxe-column field="channel" :title="$t('payment.order.field.channel')" :min-width="110">
            <template #default="{ row }">{{ channelLabel(row.channel) }}</template>
          </vxe-column>
          <vxe-column
            field="platform"
            :title="$t('payment.order.complaint.field.platform')"
            :min-width="100"
            align="center"
          >
            <template #default="{ row }">{{ platformLabel(row.platform) }}</template>
          </vxe-column>
          <vxe-column field="appName" :title="$t('payment.order.complaint.field.app')" :min-width="150">
            <template #default="{ row }">{{ row.appName || row.appId || '-' }}</template>
          </vxe-column>
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="110" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount ?? row.tradeAmount) }}</template>
          </vxe-column>
          <vxe-column
            field="complaintType"
            :title="$t('payment.order.complaint.field.complaintType')"
            :min-width="130"
            show-overflow
          >
            <!-- 微信 problem_type 为英文枚举, 展示层翻译; 支付宝中文标签原样展示 -->
            <template #default="{ row }">{{ complaintTypeLabel(row.complaintType) }}</template>
          </vxe-column>
          <vxe-column
            field="status"
            :title="$t('payment.order.complaint.field.status')"
            :min-width="110"
            align="center"
          >
            <template #default="{ row }">
              <a-tag :color="statusColor(row.status)">{{ statusLabel(row.status) }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column field="deadline" :title="$t('payment.order.complaint.field.deadline')" :min-width="190">
            <template #default="{ row }">
              <!-- 超时处理时限红字高亮, 提示须立即跟进 -->
              <span v-if="row.overdue" class="font-medium text-red-500">
                {{ formatDateTime(row.deadline) || '-' }} ({{ $t('payment.order.complaint.overdueTag') }})
              </span>
              <span v-else>{{ formatDateTime(row.deadline) || '-' }}</span>
            </template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.order.field.createTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button type="link" size="small" @click="handleView(row)">
                  {{ $t('common.view') }}
                </a-button>
                <!-- 反馈完结: 未完结、有管理权限且通道+平台支持完结 -->
                <a-button
                  v-if="canFinish(row) && hasPermission(PermCodes.Trade.Complaint.MANAGE)"
                  type="link"
                  size="small"
                  @click="handleFinish(row)"
                >
                  {{ $t('payment.order.complaint.action.finish') }}
                </a-button>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="
            ({ currentPage, pageSize }) => {
              pageConfig.currentPage = currentPage;
              pageConfig.pageSize = pageSize;
              queryPage();
            }
          "
        />
      </a-card>
    </div>
  </div>
</template>
