<script lang="ts" setup>
  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { AllocAutoConfigCard, type AllocAutoConfigRow } from '@daxpay/ui-biz/components/alloc-auto-config-card';

  import { allocAutoConfigAdapter } from '#/api/payment/global/alloc-auto-rule/alloc-auto-rule.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 自动分账配置抽屉(运营端)
   *
   * 工作台「收款场景」磁贴直接打开: 规则表(应用 × 通道商户) + 执行记录抽屉。
   * 抽屉内不套卡片外壳(共享卡 plain 模式), 标题栏右侧承载 编辑/保存/取消。
   * 规则按应用全量覆盖保存, 空数组即清空, 保存前强确认; 保存后回读并退出编辑态。
   * 运营端与商户端同构, 差异仅在卡片是否额外携带 mchNo。
   */
  defineOptions({ name: 'MchAppAllocAutoConfigDrawer' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 自动分账规则按查看权限渲染; 规则维护与任务重试另需分账管理权限
  const allocVisible = hasPermission(PermCodes.Trade.Alloc.VIEW);
  const allocManage = hasPermission(PermCodes.Trade.Alloc.MANAGE);

  // 抽屉开关(关闭请求统一经 computed setter 走未保存确认)
  const visible = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  // 编辑态: 默认只读, 有规则时标题栏「编辑」进入, 空态由卡片内大按钮进入, 保存/取消退出
  const editing = ref(false);

  const mchNo = ref('');
  const appId = ref('');
  const appName = ref('');

  // 自动分账规则行(抽屉持有, 卡片经 v-model 编辑; 保存时按应用全量覆盖)
  const allocRows = ref<AllocAutoConfigRow[]>([]);
  const rulesLoading = ref(false);
  // 规则加载失败时禁止保存: 空数组若被误提交会清空该应用全部规则
  const rulesLoadFailed = ref(false);

  // 只读空态由卡片内大按钮承载编辑入口, 标题栏「编辑」隐藏(加载中先按空态处理, 避免按钮闪现后再消失)
  const emptyGuideVisible = computed(
    () => allocVisible && !rulesLoadFailed.value && (rulesLoading.value || allocRows.value.length === 0),
  );

  /** 规则快照(保存基线, 只取参与保存的关键字段) */
  interface RuleSnapshot {
    /** 通道商户号 */
    channelMchNo: string;
    /** 延迟秒数 */
    delaySeconds: number;
    /** 是否启用 */
    enabled: boolean;
    /** 分账组 id */
    groupId: string;
  }

  // 保存基线快照与最近一次加载的完整规则行(取消/放弃关闭时回滚展示字段)
  const savedSnapshot = ref<RuleSnapshot[]>([]);
  const savedRows = ref<AllocAutoConfigRow[]>([]);

  const open = computed({
    get: () => visible.value,
    set: (value: boolean) => {
      if (value) {
        visible.value = true;
        return;
      }
      // 标题 X / ESC 关闭: 编辑中有改动时先确认
      requestClose();
    },
  });

  /**
   * 归一化当前规则行(保存基线与脏检查共用; 按通道商户排序, 消除接口返回顺序差异)
   */
  function buildSnapshot(): RuleSnapshot[] {
    return allocRows.value
      .map((row) => ({
        channelMchNo: row.channelMchNo,
        delaySeconds: row.delaySeconds ?? 1800,
        enabled: row.enabled !== false,
        groupId: row.groupId || '',
      }))
      .toSorted((a, b) => a.channelMchNo.localeCompare(b.channelMchNo));
  }

  /**
   * 是否存在未保存修改
   */
  function hasUnsavedEdit() {
    return JSON.stringify(buildSnapshot()) !== JSON.stringify(savedSnapshot.value);
  }

  /**
   * 回滚到最近一次加载/保存后的规则行(取消与放弃关闭时共用)
   */
  function discardChanges() {
    allocRows.value = savedRows.value.map((row) => ({ ...row }));
  }

  /**
   * 加载自动分账规则(打开抽屉与保存回读共用)
   */
  async function loadRules() {
    if (!mchNo.value || !appId.value || !allocVisible) {
      return;
    }
    loading.value = true;
    rulesLoadFailed.value = false;
    try {
      rulesLoading.value = true;
      try {
        const list = await allocAutoConfigAdapter.listByApp(appId.value);
        allocRows.value = list || [];
      } catch {
        // 请求错误已由拦截器统一提示; 标记失败并禁止保存, 避免空数组清空规则
        allocRows.value = [];
        rulesLoadFailed.value = true;
      } finally {
        rulesLoading.value = false;
      }
      // 记录基线: 快照用于脏检查, 完整规则行用于回滚时保留名称等展示字段
      savedRows.value = allocRows.value.map((row) => ({ ...row }));
      savedSnapshot.value = buildSnapshot();
    } finally {
      loading.value = false;
    }
  }

  /**
   * 打开抽屉并加载该应用的自动分账规则
   */
  function show(params: { appId: string; appName?: string; mchNo: string }) {
    mchNo.value = params.mchNo;
    appId.value = params.appId;
    appName.value = params.appName || '';
    editing.value = false;
    allocRows.value = [];
    savedRows.value = [];
    savedSnapshot.value = [];
    rulesLoadFailed.value = false;
    visible.value = true;
    void loadRules();
  }

  /**
   * 进入编辑态
   */
  function startEdit() {
    editing.value = true;
  }

  /**
   * 取消编辑: 有改动先确认, 确认后回滚快照并退出
   */
  function handleCancel() {
    if (!hasUnsavedEdit()) {
      editing.value = false;
      return;
    }
    confirm({
      title: $t('payment.merchant.allocAutoConfig.confirmLeaveTitle'),
      content: $t('payment.merchant.allocAutoConfig.confirmLeaveDesc'),
      okText: $t('payment.merchant.allocAutoConfig.discardChange'),
      cancelText: $t('payment.merchant.allocAutoConfig.continueEdit'),
      okButtonProps: { danger: true },
      onOk() {
        discardChanges();
        editing.value = false;
      },
    });
  }

  /**
   * 关闭抽屉: 编辑中有改动时二次确认, 确认后回滚并关闭
   */
  function requestClose() {
    if (!editing.value || !hasUnsavedEdit()) {
      visible.value = false;
      editing.value = false;
      return;
    }
    confirm({
      title: $t('payment.merchant.allocAutoConfig.confirmLeaveTitle'),
      content: $t('payment.merchant.allocAutoConfig.confirmLeaveDesc'),
      okText: $t('payment.merchant.allocAutoConfig.discardChange'),
      cancelText: $t('payment.merchant.allocAutoConfig.continueEdit'),
      okButtonProps: { danger: true },
      onOk() {
        discardChanges();
        editing.value = false;
        visible.value = false;
      },
    });
  }

  /**
   * 保存前校验规则行(分账组必选; 延迟换算分钟须在 0 ~ 10080)
   */
  function validateAllocRows(): string | undefined {
    for (const row of allocRows.value) {
      const label = row.channelMerchantName || row.channelMchNo;
      if (!row.groupId) {
        return $t('payment.allocAuto.message.groupRequired', { name: label });
      }
      const minutes = Math.round((row.delaySeconds ?? 0) / 60);
      if (minutes < 0 || minutes > 10_080) {
        return `${label}: ${$t('payment.allocAuto.delayTip')}`;
      }
    }
    return undefined;
  }

  /**
   * 执行保存: 按应用全量覆盖规则, 成功后回读(后端会按通道最小间隔上调延迟)并退出编辑态
   */
  async function persist() {
    if (!appId.value) {
      return;
    }
    saving.value = true;
    try {
      await allocAutoConfigAdapter.saveBatch(appId.value, allocRows.value);
      await loadRules();
      editing.value = false;
      message.success($t('payment.merchant.allocAutoConfig.saveSuccess'));
    } catch {
      // 请求错误已由拦截器统一提示, 停留编辑态供修正后重试
    } finally {
      saving.value = false;
    }
  }

  /**
   * 标题栏保存入口: 校验规则行 → (清空规则时二次确认) → 执行保存
   */
  async function handleSave() {
    if (!appId.value || saving.value || rulesLoadFailed.value) {
      return;
    }
    const error = validateAllocRows();
    if (error) {
      message.warning(error);
      return;
    }
    // 无改动直接退出编辑态, 不发请求
    if (!hasUnsavedEdit()) {
      editing.value = false;
      return;
    }
    // 空规则是全量覆盖语义(会删除该应用全部规则), 保存前强确认
    if (allocRows.value.length === 0 && savedSnapshot.value.length > 0) {
      confirm({
        title: $t('payment.merchant.allocAutoConfig.clearAllocTitle'),
        content: $t('payment.merchant.allocAutoConfig.clearAllocDesc'),
        okText: $t('payment.merchant.allocAutoConfig.clearAndSave'),
        cancelText: $t('common.cancelText'),
        okButtonProps: { danger: true },
        onOk() {
          return persist();
        },
      });
      return;
    }
    await persist();
  }

  defineExpose({ show });
</script>

<template>
  <a-drawer
    v-model:open="open"
    :default-size="1100"
    resizable
    destroy-on-hidden
    :mask-closable="false"
    :keyboard="false"
  >
    <template #title>
      <div class="drawer-title">
        <div class="drawer-title__main">
          <span>{{ $t('payment.merchant.allocAutoConfig.title') }}</span>
          <span v-if="appName" class="drawer-title__app">{{ appName }}</span>
        </div>
        <!-- 标题栏操作: 只读且已有规则时「编辑」(空态由卡片内大按钮进入); 编辑态「取消/保存」 -->
        <a-space :size="8" class="drawer-title__actions">
          <template v-if="allocManage && !editing && !emptyGuideVisible">
            <a-button type="primary" size="small" :disabled="rulesLoadFailed" @click="startEdit">
              {{ $t('common.edit') }}
            </a-button>
          </template>
          <template v-else-if="allocManage && editing">
            <a-button size="small" @click="handleCancel">{{ $t('common.cancel') }}</a-button>
            <a-button type="primary" size="small" :loading="saving" :disabled="rulesLoadFailed" @click="handleSave">
              {{ $t('common.save') }}
            </a-button>
          </template>
        </a-space>
      </div>
    </template>

    <a-spin :spinning="loading">
      <div v-if="rulesLoadFailed" class="mb-3">
        <a-alert type="warning" show-icon :message="$t('payment.merchant.allocAutoConfig.loadFailed')" />
      </div>
      <!-- 规则表: plain 模式去掉卡片外壳, 避免抽屉里大卡套小卡 -->
      <AllocAutoConfigCard
        v-if="allocVisible"
        v-model="allocRows"
        plain
        :adapter="allocAutoConfigAdapter"
        :app-id="appId"
        :can-edit="allocManage && !rulesLoadFailed"
        :can-manage="allocManage && editing"
        :editing="editing"
        :loading="rulesLoading"
        :mch-no="mchNo"
        @edit="startEdit"
      />
      <a-empty v-else :description="$t('payment.merchant.allocAutoConfig.noPermission')" />
    </a-spin>
  </a-drawer>
</template>

<style scoped>
  /* 抽屉标题行: 标题 + 应用名 + 右侧操作(与系统关闭按钮留出间距) */
  .drawer-title {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
    padding-right: 16px;
  }

  .drawer-title__main {
    display: flex;
    gap: 8px;
    align-items: baseline;
    min-width: 0;
  }

  .drawer-title__app {
    overflow: hidden;
    font-size: 12px;
    font-weight: 400;
    color: hsl(var(--muted-foreground));
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .drawer-title__actions {
    flex: none;
  }
</style>
