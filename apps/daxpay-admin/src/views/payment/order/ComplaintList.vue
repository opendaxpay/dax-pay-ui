<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useContextScope } from '@daxpay/ui-biz/hooks/useContextScope';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { MerchantApi, merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import {
    ComplaintApi,
    type ComplaintNegoResult,
    type ComplaintNotifyRecordResult,
    type ComplaintResult,
  } from '#/api/payment/order/complaint.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import ComplaintSyncModal from './components/ComplaintSyncModal.vue';
  import ComplaintSyncRecordDrawer from './components/ComplaintSyncRecordDrawer.vue';
  import { useOrderLabels } from './composables/useOrderLabels';

  defineOptions({ name: 'ComplaintList' });

  const route = useRoute();
  const router = useRouter();

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();
  // 支付通道展示名(通道编码 → 10 语种名称, 缺失映射回退原编码)
  const { channelLabel } = useOrderLabels();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(200);

  const loading = ref(false);
  const actionLoading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const queryForm = ref<Record<string, any>>({});
  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  const tableData = ref<ComplaintResult[]>([]);

  // 同步弹窗(手动同步范围选择)
  const syncModalOpen = ref(false);
  // 同步记录抽屉: 轮次列表 + 单轮明细
  const syncRecordOpen = ref(false);
  // 指定轮次时抽屉直接定位到该轮明细(通道商户页触发同步后跳转)
  const initialSyncTaskId = ref<string>();

  // 详情抽屉
  const drawerVisible = ref(false);
  const detailLoading = ref(false);
  // 单笔同步刷新(按通道投诉单号回查)
  const syncOneLoading = ref(false);
  const detail = ref<ComplaintResult>({});
  const negoList = ref<ComplaintNegoResult[]>([]);
  const negoLoading = ref(false);
  // 回调记录(通道投诉通知接收台账, 加载失败不阻断详情)
  const notifyRecords = ref<ComplaintNotifyRecordResult[]>([]);
  const notifyLoading = ref(false);

  // 用户投诉图片(微信经代理下载为对象 URL, 支付宝为公网 URL 直连)
  const payerImages = ref<{ mediaId: string; url?: string }[]>([]);
  const payerImageLoading = ref(false);
  // 代理下载产生的对象 URL, 关闭抽屉/切换单据时统一释放
  const objectUrls: string[] = [];

  // 回复表单
  const replyContent = ref('');
  const replyImages = ref<{ name: string; token: string }[]>([]);
  const uploadLoading = ref(false);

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

  const queryFields = computed<QueryField[]>(() => {
    const fields: QueryField[] = [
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
        // 商户
        type: 'merchant',
        field: 'mchNo',
        name: $t('payment.order.field.merchant'),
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
    ];
    // 子页锁定字段不再展示(商户筛选由工作台带入)
    return fields.filter((field) => !field.field || !scope.isLocked(field.field));
  });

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

  // 联系方式脱敏展示
  function maskContact(contact?: string): string {
    if (!contact) return '-';
    if (contact.length <= 7) return contact;
    return `${contact.slice(0, 3)}****${contact.slice(-4)}`;
  }

  // 通道投诉能力判断(详情/列表均由后端下发 abilities)
  function hasAbility(ability: string): boolean {
    return detail.value.abilities?.includes(ability) ?? false;
  }

  // 列表行能力判断(列表接口同样逐条下发 abilities)
  function rowHasAbility(row: ComplaintResult, ability: string): boolean {
    return row.abilities?.includes(ability) ?? false;
  }

  // 未完结且通道支持完结时才允许反馈完结
  function canFinish(row: ComplaintResult): boolean {
    return row.status !== 'finished' && rowHasAbility(row, 'FINISH');
  }

  const canReply = computed(() => {
    return detail.value.status !== 'finished' && hasPermission(PermCodes.Trade.Complaint.MANAGE) && hasAbility('REPLY');
  });

  // 详情页单笔同步刷新: 有管理权限且通道+平台支持单笔回查
  const canSyncOne = computed(() => {
    return hasPermission(PermCodes.Trade.Complaint.MANAGE) && hasAbility('SYNC_ONE');
  });

  // 回调记录表格列(通道通知接收台账, 紧凑展示排查依据)
  const notifyRecordColumns = computed(() => [
    {
      dataIndex: 'createTime',
      key: 'createTime',
      title: $t('payment.order.complaint.notifyRecord.createTime'),
      width: 170,
    },
    {
      dataIndex: 'notifyId',
      key: 'notifyId',
      title: $t('payment.order.complaint.notifyRecord.notifyId'),
      width: 240,
      ellipsis: true,
    },
    {
      dataIndex: 'eventType',
      key: 'eventType',
      title: $t('payment.order.complaint.notifyRecord.eventType'),
      width: 160,
      ellipsis: true,
    },
    {
      dataIndex: 'actionType',
      key: 'actionType',
      title: $t('payment.order.complaint.notifyRecord.actionType'),
      width: 140,
      ellipsis: true,
    },
    {
      dataIndex: 'status',
      key: 'status',
      title: $t('payment.order.complaint.notifyRecord.status'),
      width: 100,
    },
    {
      dataIndex: 'taskId',
      key: 'taskId',
      title: $t('payment.order.complaint.notifyRecord.taskId'),
      width: 180,
      ellipsis: true,
    },
    {
      dataIndex: 'errorMsg',
      key: 'errorMsg',
      title: $t('payment.order.complaint.notifyRecord.errorMsg'),
      ellipsis: true,
    },
  ]);

  // 回调处理状态文案(复用同步记录状态词条: 成功/失败/跳过)
  function notifyStatusLabel(status?: string): string {
    if (status === 'success') return $t('payment.order.complaint.sync.status.success');
    if (status === 'failed') return $t('payment.order.complaint.sync.status.failed');
    if (status === 'skipped') return $t('payment.order.complaint.sync.status.skipped');
    return status || '-';
  }

  // 回调处理状态标签颜色(success=绿 failed=红 skipped=默认)
  function notifyStatusColor(status?: string): string {
    if (status === 'success') return 'green';
    if (status === 'failed') return 'red';
    return 'default';
  }

  // 协商方向: 用户灰 / 商户蓝 / 平台紫
  function negoColor(direction?: string): string {
    if (direction === 'merchant') return 'blue';
    if (direction === 'platform') return 'purple';
    return 'gray';
  }

  function negoDirectionLabel(direction?: string): string {
    if (direction === 'merchant') return $t('payment.order.complaint.nego.merchant');
    if (direction === 'platform') return $t('payment.order.complaint.nego.platform');
    return $t('payment.order.complaint.nego.user');
  }

  // 解析图片资源列表(后端存 JSON 数组字符串)
  function parseImageIds(raw?: string): string[] {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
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

  // 通道商户工作台子页: URL 带 mchNo/channelMchNo 进入时锁定作用域并隐藏对应筛选; 菜单直连行为不变
  const scope = useContextScope({
    routePath: ['/trade/complaint', '/trade/complaint/channel'],
    entryKeys: ['mchNo', 'channelMchNo'],
    queryForm,
    resolveMerchant: (mchNo) => MerchantApi.findByMchNo(mchNo).then((res) => res.data),
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包
  const { active: scopeActive } = scope;
  // 子页同步范围默认锁定当前通道商户, 避免在单商户子页误触发全量同步
  const lockedChannelMchNo = computed(() => scope.lockedValues.value.channelMchNo || '');

  function resetQuery() {
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  /**
   * 打开手动同步弹窗
   *
   * 同步为异步任务(按时间窗向各通道拉取投诉), 提交后可在同步记录中逐轮查看结果。
   */
  function handleOpenSync() {
    syncModalOpen.value = true;
  }

  // 同步任务提交成功: 打开同步记录并定位到本轮
  function handleSynced(taskId: string) {
    initialSyncTaskId.value = taskId;
    syncRecordOpen.value = true;
  }

  // 打开同步记录(不指定轮次, 从第一页轮次列表开始)
  function handleOpenSyncRecord() {
    initialSyncTaskId.value = undefined;
    syncRecordOpen.value = true;
  }

  // 释放代理下载产生的对象 URL
  function clearPayerImages() {
    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }
    objectUrls.length = 0;
    payerImages.value = [];
  }

  /**
   * 加载用户投诉图片
   *
   * 微信临时图片资源必须经主应用代理下载(直连会暴露通道凭据), 且临时资源会过期;
   * 支付宝无 IMAGE 能力, 资源本身就是公网 URL, 直接交给 a-image 加载。
   */
  async function loadPayerImages() {
    clearPayerImages();
    const complaintId = detail.value.id;
    const mediaIds = parseImageIds(detail.value.payerImageIds);
    if (mediaIds.length === 0 || !complaintId) {
      return;
    }
    if (!hasAbility('IMAGE')) {
      payerImages.value = mediaIds.map((mediaId) => ({ mediaId, url: mediaId }));
      return;
    }
    payerImageLoading.value = true;
    try {
      const loaded = await Promise.all(
        mediaIds.map(async (mediaId) => {
          try {
            const blob = await ComplaintApi.downloadImage(complaintId, mediaId);
            // 业务异常(过期/能力不支持)时后端回 JSON 体而非图片, 按失败项处理
            if (blob.type.includes('json')) {
              return { mediaId };
            }
            const url = URL.createObjectURL(blob);
            objectUrls.push(url);
            return { mediaId, url };
          } catch {
            // 临时资源过期是预期场景, 失败项原位提示, 不阻断其余图片
            return { mediaId };
          }
        }),
      );
      payerImages.value = loaded;
      if (loaded.some((item) => !item.url)) {
        message.error($t('payment.order.complaint.imageExpired'));
      }
    } finally {
      payerImageLoading.value = false;
    }
  }

  async function loadNegotiations(complaintId: string) {
    negoLoading.value = true;
    try {
      const { data } = await ComplaintApi.negotiationList(complaintId);
      negoList.value = data || [];
    } finally {
      negoLoading.value = false;
    }
  }

  /** 加载投诉回调记录(辅助排查信息, 失败不影响详情与协商记录) */
  async function loadNotifyRecords(complaintId: string) {
    notifyLoading.value = true;
    try {
      const { data } = await ComplaintApi.notifyRecordList(complaintId);
      notifyRecords.value = data || [];
    } catch {
      // 回调记录拉取失败保持空态, 不阻断详情展示
      notifyRecords.value = [];
    } finally {
      notifyLoading.value = false;
    }
  }

  async function refreshDetail() {
    if (!detail.value.id) return;
    const { data } = await ComplaintApi.getById(detail.value.id);
    if (data) {
      detail.value = data;
    }
  }

  /**
   * 单笔同步刷新
   *
   * 按通道投诉单号回查单笔, 覆盖 7 天窗口外老投诉/已完结单的状态变更与图片资源重取;
   * 同步会更新投诉单与协商记录, 成功后详情、时间线、图片一并重载。
   */
  async function handleSyncOne() {
    const complaintId = detail.value.id;
    if (!complaintId) return;
    syncOneLoading.value = true;
    try {
      const { data } = await ComplaintApi.syncOne(complaintId);
      if (data) {
        detail.value = data;
      }
      await Promise.all([loadNegotiations(complaintId), loadNotifyRecords(complaintId), loadPayerImages()]);
      message.success($t('payment.order.complaint.confirm.syncOneSuccess'));
    } finally {
      syncOneLoading.value = false;
    }
  }

  async function handleView(row: ComplaintResult) {
    drawerVisible.value = true;
    detail.value = row;
    replyContent.value = '';
    replyImages.value = [];
    negoList.value = [];
    notifyRecords.value = [];
    clearPayerImages();
    if (!row.id) {
      return;
    }
    detailLoading.value = true;
    try {
      await refreshDetail();
      await Promise.all([loadNegotiations(row.id), loadNotifyRecords(row.id), loadPayerImages()]);
    } finally {
      detailLoading.value = false;
    }
  }

  /**
   * 上传处理凭证图片
   *
   * 先转 base64 交后端换取通道侧凭证 token, 回复时随 imageTokens 一起提交;
   * 返回 false 阻止 a-upload 走默认上传。
   */
  async function handleUploadImage(file: File) {
    const complaintId = detail.value.id;
    if (!complaintId) {
      return false;
    }
    uploadLoading.value = true;
    try {
      const fileBase64 = await fileToBase64(file);
      const { data } = await ComplaintApi.uploadImage({
        complaintId,
        fileName: file.name,
        fileBase64,
      });
      if (data) {
        replyImages.value.push({ token: data, name: file.name });
        message.success($t('payment.order.complaint.uploadSuccess'));
      }
    } finally {
      uploadLoading.value = false;
    }
    return false;
  }

  /** 读取文件为 base64(去掉 data:image/...;base64, 前缀) */
  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        const result = String(reader.result);
        resolve(result.slice(result.indexOf(',') + 1));
      });
      reader.addEventListener('error', reject);
      reader.readAsDataURL(file);
    });
  }

  function removeReplyImage(token: string) {
    replyImages.value = replyImages.value.filter((item) => item.token !== token);
  }

  async function handleReply() {
    const complaintId = detail.value.id;
    if (!complaintId) {
      return;
    }
    if (!replyContent.value.trim()) {
      message.warning($t('payment.order.complaint.replyRequired'));
      return;
    }
    actionLoading.value = true;
    try {
      await ComplaintApi.reply({
        id: complaintId,
        content: replyContent.value.trim(),
        imageTokens: replyImages.value.map((item) => item.token),
      });
      message.success($t('payment.order.complaint.replySuccess'));
      replyContent.value = '';
      replyImages.value = [];
      // 回复会落本地协商记录并翻转状态, 详情与时间线同步刷新
      await Promise.all([loadNegotiations(complaintId), refreshDetail()]);
      queryPage();
    } finally {
      actionLoading.value = false;
    }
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

  /**
   * 查看关联交易: 跳支付交易列表并按资金交易号预填查询
   */
  function goTradeList(tradeNo?: string) {
    if (!tradeNo) {
      return;
    }
    router.push({ path: '/trade/pay-trade', query: { tradeNo } });
  }

  // 子页锁定对象名(工作台磁贴带 channelMchName 进入; 缺失时回落通道商户号)
  const scopeName = computed(() => {
    const name = route.query.channelMchName;
    return typeof name === 'string' && name ? name : scope.lockedValues.value.channelMchNo || '';
  });

  function handleBack() {
    // 优先回来源工作台; 直接打开子页(无历史)时回通道商户列表兜底
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push({ path: '/payment/global/channel-merchant' });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 从通道商户页触发同步后跳转进入: 自动打开同步记录并定位本轮, 随后清除 query 防止刷新重复触发
    const syncTaskId = route.query.syncTaskId;
    if (typeof syncTaskId === 'string' && syncTaskId) {
      initialSyncTaskId.value = syncTaskId;
      syncRecordOpen.value = true;
      router.replace({ query: { ...route.query, syncTaskId: undefined } });
    }
    // 支付详情投诉区块「查看全部」跳转: 按路由携带的资金交易号预填查询
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
    }
    queryPage();
  });

  // keep-alive 复用组件不再走 onMounted: 同路由 query 的 tradeNo 变化时重新预填并查询
  watch(
    () => route.query.tradeNo,
    (tradeNo) => {
      if (typeof tradeNo === 'string' && tradeNo) {
        queryForm.value.tradeNo = tradeNo;
        pageConfig.value.currentPage = 1;
        queryPage();
      }
    },
  );

  onUnmounted(() => {
    clearPayerImages();
  });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <template v-if="scopeActive" #title>
        <PageTitleBar back :title="$t('payment.order.complaint.title')" :name="scopeName" @back="handleBack" />
      </template>
      <BQuery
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
              <!-- 立即同步: 打开同步弹窗选择同步范围(异步执行) -->
              <a-button v-if="hasPermission(PermCodes.Trade.Complaint.MANAGE)" @click="handleOpenSync">
                {{ $t('payment.order.complaint.action.syncNow') }}
              </a-button>
              <!-- 同步记录: 查看每轮同步的通道商户拉取结果 -->
              <a-button v-if="hasPermission(PermCodes.Trade.Complaint.VIEW)" @click="handleOpenSyncRecord">
                {{ $t('payment.order.complaint.action.syncRecord') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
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
          <vxe-column field="mchName" :title="$t('payment.order.field.merchant')" :min-width="150">
            <template #default="{ row }">
              <NameNoCell :name="row.mchName" :no="row.mchNo" />
            </template>
          </vxe-column>
          <vxe-column field="appName" :title="$t('payment.order.complaint.field.app')" :min-width="150">
            <template #default="{ row }">
              <NameNoCell :name="row.appName" :no="row.appId" />
            </template>
          </vxe-column>
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="110" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <vxe-column
            field="complaintType"
            :title="$t('payment.order.complaint.field.complaintType')"
            :min-width="130"
            show-overflow
          />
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
          <vxe-column
            field="complaintTime"
            :title="$t('payment.order.complaint.field.complaintTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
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

    <a-drawer
      v-model:open="drawerVisible"
      :title="$t('payment.order.complaint.detail')"
      :default-size="760"
      destroy-on-hidden
      @close="clearPayerImages"
    >
      <template #extra>
        <!-- 单笔同步刷新: 按通道投诉单号回查并落库, 覆盖窗口外/已完结单的状态变更 -->
        <a-button v-if="canSyncOne" size="small" :loading="syncOneLoading" @click="handleSyncOne">
          {{ $t('payment.order.complaint.action.syncOne') }}
        </a-button>
      </template>
      <a-spin :spinning="detailLoading">
        <a-divider orientation="left" plain>
          {{ $t('payment.order.complaint.section.basic') }}
        </a-divider>
        <a-descriptions :column="2" size="small" bordered>
          <a-descriptions-item :label="$t('payment.order.complaint.field.complaintNo')">
            {{ detail.complaintNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.channelComplaintId')">
            {{ detail.channelComplaintId || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.platform')">
            {{ platformLabel(detail.platform) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.channel')">
            {{ channelLabel(detail.channel) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.channelMchNo')">
            {{ detail.channelMchNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.merchant')">
            <NameNoCell :name="detail.mchName" :no="detail.mchNo" />
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.app')">
            {{ detail.appName || detail.appId || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.amount')">
            {{ formatAmount(detail.amount) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.tradeNo')">
            <template v-if="detail.tradeNo">
              <span class="font-mono">{{ detail.tradeNo }}</span>
              <!-- 查看关联交易: 跳支付交易列表并按资金交易号预填查询 -->
              <a class="vben-link ml-2" href="javascript:" @click="goTradeList(detail.tradeNo)">
                {{ $t('payment.order.complaint.action.viewTrade') }}
              </a>
            </template>
            <span v-else>-</span>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.complaintType')" :span="2">
            {{ detail.complaintType || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.payerName')">
            {{ detail.payerName || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.payerContact')">
            {{ maskContact(detail.payerContact) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.status')">
            <a-tag :color="statusColor(detail.status)">{{ statusLabel(detail.status) }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.channelStatus')">
            {{ detail.channelStatus || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.deadline')">
            <span v-if="detail.overdue" class="font-medium text-red-500">
              {{ formatDateTime(detail.deadline) || '-' }} ({{ $t('payment.order.complaint.overdueTag') }})
            </span>
            <span v-else>{{ formatDateTime(detail.deadline) || '-' }}</span>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.replyCount')">
            {{ detail.replyCount ?? '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.syncTime')">
            {{ formatDateTime(detail.syncTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.finishTime')">
            {{ formatDateTime(detail.finishTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.complaintReason')" :span="2">
            {{ detail.complaintReason || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.complaint.field.complaintContent')" :span="2">
            <div class="break-all whitespace-pre-wrap">{{ detail.complaintContent || '-' }}</div>
          </a-descriptions-item>
        </a-descriptions>

        <a-divider orientation="left" plain>
          {{ $t('payment.order.complaint.section.images') }}
        </a-divider>
        <a-spin :spinning="payerImageLoading">
          <div v-if="payerImages.length > 0" class="flex flex-wrap gap-3">
            <template v-for="image in payerImages" :key="image.mediaId">
              <a-image v-if="image.url" :src="image.url" :width="96" />
              <!-- 微信临时图片资源过期: 下载失败项原位提示, 等待下一轮同步刷新 -->
              <div v-else class="text-xs text-muted-foreground">
                {{ $t('payment.order.complaint.imageExpired') }}
              </div>
            </template>
          </div>
          <div v-else class="text-sm text-muted-foreground">
            {{ $t('payment.order.complaint.imageEmpty') }}
          </div>
        </a-spin>

        <a-divider orientation="left" plain>
          {{ $t('payment.order.complaint.section.negotiation') }}
        </a-divider>
        <a-spin :spinning="negoLoading">
          <a-timeline>
            <a-timeline-item v-for="nego in negoList" :key="nego.id" :color="negoColor(nego.direction)">
              <div class="text-xs text-muted-foreground">
                {{ negoDirectionLabel(nego.direction) }}
                {{ formatDateTime(nego.negoTime) }}
                <span v-if="nego.operatorName"> · {{ nego.operatorName }}</span>
              </div>
              <div class="text-sm break-all">{{ nego.content || '-' }}</div>
              <div v-if="parseImageIds(nego.imageIds).length > 0" class="text-xs text-muted-foreground">
                {{ $t('payment.order.complaint.imageCount', { count: parseImageIds(nego.imageIds).length }) }}
              </div>
            </a-timeline-item>
            <a-timeline-item v-if="negoList.length === 0" color="gray">
              <span class="text-muted-foreground">{{ $t('payment.order.complaint.nego.empty') }}</span>
            </a-timeline-item>
          </a-timeline>
        </a-spin>

        <a-divider orientation="left" plain>
          {{ $t('payment.order.complaint.notifyRecord.title') }}
        </a-divider>
        <a-spin :spinning="notifyLoading">
          <a-table
            v-if="notifyRecords.length > 0"
            :columns="notifyRecordColumns"
            :data-source="notifyRecords"
            :pagination="false"
            :scroll="{ x: 1080 }"
            row-key="id"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'createTime'">
                {{ formatDateTime((record as ComplaintNotifyRecordResult).createTime) || '-' }}
              </template>
              <template v-else-if="column.key === 'notifyId'">
                <span class="font-mono text-xs">{{ (record as ComplaintNotifyRecordResult).notifyId || '-' }}</span>
              </template>
              <template v-else-if="column.key === 'eventType'">
                {{ (record as ComplaintNotifyRecordResult).eventType || '-' }}
              </template>
              <template v-else-if="column.key === 'actionType'">
                {{ (record as ComplaintNotifyRecordResult).actionType || '-' }}
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag :color="notifyStatusColor((record as ComplaintNotifyRecordResult).status)">
                  {{ notifyStatusLabel((record as ComplaintNotifyRecordResult).status) }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'taskId'">
                <span class="font-mono text-xs">{{ (record as ComplaintNotifyRecordResult).taskId || '-' }}</span>
              </template>
              <template v-else-if="column.key === 'errorMsg'">
                <span class="break-all">{{ (record as ComplaintNotifyRecordResult).errorMsg || '-' }}</span>
              </template>
            </template>
          </a-table>
          <div v-else-if="!notifyLoading" class="text-sm text-muted-foreground">
            {{ $t('payment.order.complaint.notifyRecord.empty') }}
          </div>
        </a-spin>

        <template v-if="canReply">
          <a-divider orientation="left" plain>
            {{ $t('payment.order.complaint.section.reply') }}
          </a-divider>
          <a-textarea
            v-model:value="replyContent"
            :rows="4"
            :maxlength="500"
            show-count
            :placeholder="$t('payment.order.complaint.replyPlaceholder')"
          />
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <a-upload :show-upload-list="false" accept="image/*" :before-upload="handleUploadImage">
              <a-button size="small" :loading="uploadLoading">
                {{ $t('payment.order.complaint.action.upload') }}
              </a-button>
            </a-upload>
            <a-tag v-for="image in replyImages" :key="image.token" closable @close="removeReplyImage(image.token)">
              {{ image.name }}
            </a-tag>
            <a-button class="!ml-auto" type="primary" size="small" :loading="actionLoading" @click="handleReply">
              {{ $t('payment.order.complaint.action.reply') }}
            </a-button>
          </div>
        </template>
      </a-spin>
    </a-drawer>

    <!-- 同步投诉弹窗: 选择全部/指定通道商户范围(子页默认锁定当前通道商户) -->
    <ComplaintSyncModal
      v-model:open="syncModalOpen"
      :default-channel-mch-no="lockedChannelMchNo || undefined"
      @synced="handleSynced"
    />
    <!-- 同步记录抽屉: 轮次列表 + 单轮通道商户明细 -->
    <ComplaintSyncRecordDrawer v-model:open="syncRecordOpen" :initial-task-id="initialSyncTaskId" />
  </div>
</template>
