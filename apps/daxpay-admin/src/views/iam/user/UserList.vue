<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { User } from '#/api/iam/user.api';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';
  import { useUserStore } from '@vben/stores';
  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';

  import { UserApi } from '#/api/iam/user.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { ResetPasswordModal } from '#/components/reset-password';
  import { PermCodes } from '#/constants/perm-codes';
  import { ClientCode } from '#/enums/clientCode';
  import { useClientOptions } from '#/hooks/useClientOptions';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import useTablePage from '#/hooks/useTablePage';

  import UserAdd from './components/UserAdd.vue';
  import UserEdit from './components/UserEdit.vue';
  import UserInfo from './components/UserInfo.vue';
  import UserRoleAssign from './components/UserRoleAssign.vue';
  import UserSocialBind from './components/UserSocialBind.vue';

  /**
   * Tab 配置项接口
   */
  interface TabItem {
    key: string;
    label: string;
    clientCode: string;
  }

  // 终端主数据(排除 gateway, 用户管理仅 admin/merchant)
  const { options: clientOptions } = useClientOptions(true);

  // Tab 列表由主数据生成
  const tabItems = computed<TabItem[]>(() =>
    clientOptions.value.map((item) => ({
      key: item.value,
      label: item.label,
      clientCode: item.value,
    })),
  );

  // 权限
  const { confirm, message } = useMessage();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(180);
  const { hasPermission, hasAnyPermission } = usePermission();

  // 当前登录账号: 删除自身会造成不可逆注销并当场失去系统入口, 行级禁用防呆(后端同口径拦截)
  const userStore = useUserStore();
  const currentUserId = computed(() => userStore.userInfo?.id);

  // 当前选中的 Tab，默认选中运营端
  const activeTab = ref(ClientCode.ADMIN);

  // 表格引用
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const userAddRef = ref();
  const userEditRef = ref();
  const userInfoRef = ref();
  const userResetPasswordRef = ref();
  const userRoleAssignRef = ref();
  const userSocialBindRef = ref();

  // 选中的行
  const selectedRows = ref<User[]>([]);

  // 查询条件
  const queryForm = ref<Record<string, any>>({
    clientCode: 'admin',
  });

  // 用户状态下拉选项
  const statusOptions = computed(() => [
    // 正常
    { label: $t('iam.user.status.normal'), value: 'normal' },
    // 锁定
    { label: $t('iam.user.status.lock'), value: 'lock' },
    // 封禁
    { label: $t('iam.user.status.ban'), value: 'ban' },
  ]);

  // 查询字段配置
  const queryFields = computed<QueryField[]>(() => [
    { field: 'name', name: $t('iam.user.field.name'), placeholder: $t('common.pleaseInput') },
    { field: 'account', name: $t('iam.user.field.account'), placeholder: $t('common.pleaseInput') },
    { field: 'status', type: 'list', name: $t('iam.user.field.status'), selectList: statusOptions.value },
    { field: 'email', name: $t('iam.user.field.email'), placeholder: $t('common.pleaseInput') },
  ]);

  // 是否显示新增按钮（只有运营端才显示）
  const showAddButton = ref(true);

  // 是否为运营端（用于控制编辑和分配角色权限）
  const isAdminClient = computed(() => activeTab.value === 'admin');

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    queryPage();
  });

  /**
   * 查询分页数据
   */
  async function queryPage() {
    const { data } = await UserApi.page({
      current: pages.current,
      size: pages.size,
      ...queryForm.value,
    });
    pageQueryResHandle(data);
    // 翻页/重查后清空勾选: 批量动作只作用于当前页勾选
    xTable.value?.clearCheckboxRow();
    selectedRows.value = [];
  }

  const { loading, pages, pagination, pageQueryResHandle, handleTableChange } = useTablePage<User>(queryPage);
  // 保持原有每页 20 条
  pages.size = 20;

  /**
   * Tab 切换处理
   */
  function handleTabChange(key: string) {
    activeTab.value = key as ClientCode;
    const tabItem = tabItems.value.find((item) => item.key === key);
    queryForm.value.clientCode = tabItem?.clientCode || '';
    // 只有运营端才显示新增按钮
    showAddButton.value = queryForm.value.clientCode === ClientCode.ADMIN;
    pages.current = 1;
    queryPage();
  }

  /**
   * 重置查询
   */
  function resetQuery() {
    // 只重置查询条件，不改变 Tab 状态（clientCode）
    const clientCode = queryForm.value.clientCode;
    queryForm.value = { clientCode };
    pages.current = 1;
    queryPage();
  }

  /**
   * 复选框变化
   */
  function handleCheckboxChange() {
    const records = xTable.value?.getCheckboxRecords() || [];
    selectedRows.value = records;
  }

  /**
   * 新增
   */
  function handleAdd() {
    userAddRef.value?.show();
  }

  /**
   * 编辑
   */
  function handleEdit(row: any) {
    userEditRef.value?.show(row.id);
  }

  /**
   * 查看
   */
  function handleView(row: any) {
    userInfoRef.value?.show(row.id);
  }

  /**
   * 角色展示(roleName 为 i18nKey, $t 渲染; 缺翻译回退 roleCode)
   */
  function getRoleDisplay(row: any): string {
    if (!row.roleName) return '-';
    const text = $t(row.roleName);
    return text && text !== row.roleName ? text : row.roleCode || row.roleName;
  }

  /**
   * 获取更多操作菜单配置
   */
  function getActionMenu(row: any): MenuProps {
    return {
      items: [
        // 分配角色(内置超管无需角色, 后端同拦)
        {
          key: 'assignRole',
          label: $t('iam.user.action.assignRole'),
          disabled: !hasPermission(PermCodes.Iam.User.ASSIGN_ROLE) || !isAdminClient.value || !!row.administrator,
        },
        // 重置密码
        {
          key: 'resetPassword',
          label: $t('iam.user.action.resetPassword'),
          disabled: !hasPermission(PermCodes.Iam.User.RESET_PASSWORD),
        },
        // 三方绑定(内置超管的安全凭证不可由运营端代解绑, 后端同拦)
        {
          key: 'socialBind',
          label: $t('iam.user.action.socialBind'),
          disabled: !hasPermission(PermCodes.Iam.User.VIEW) || !!row.administrator,
        },
        { type: 'divider' },
        // 封禁(内置超管后端同拦: 登录链跳过状态检查, 封禁只会造成矛盾态)
        {
          key: 'ban',
          label: $t('iam.user.action.ban'),
          disabled: !hasPermission(PermCodes.Iam.User.STATUS) || row.status === 'ban' || !!row.administrator,
        },
        // 解锁（后端 unlock 无条件置为 NORMAL，对 lock/ban 均生效）
        {
          key: 'unlock',
          label: $t('iam.user.action.unlock'),
          disabled: !hasPermission(PermCodes.Iam.User.STATUS) || row.status === 'normal',
        },
        { type: 'divider' },
        // 删除(注销式, 不可恢复); 挂靠商户的用户由后端拒绝并引导去商户侧,
        // 前端不做条件隐藏, 内置超管与当前登录账号由后端拦截、行级禁用防呆
        {
          key: 'delete',
          label: $t('common.delete'),
          danger: true,
          disabled:
            !hasPermission(PermCodes.Iam.User.MANAGE) ||
            !!row.administrator ||
            String(row.id) === String(currentUserId.value),
        },
      ],
      onClick: ({ key }: { key: string }) => {
        switch (key) {
          case 'assignRole': {
            handleAssignRole(row);

            break;
          }
          case 'ban': {
            handleBan([row.id]);

            break;
          }
          case 'delete': {
            handleDelete(row);

            break;
          }
          case 'resetPassword': {
            handleResetPassword([row.id]);

            break;
          }
          case 'socialBind': {
            handleSocialBind(row);

            break;
          }
          case 'unlock': {
            handleUnlock([row.id]);

            break;
          }
          // No default
        }
      },
    };
  }

  /**
   * 获取批量操作菜单配置
   */
  function getBatchActionMenu(): MenuProps {
    return {
      items: [
        // 批量封禁
        {
          key: 'ban',
          label: $t('iam.user.action.batchBan'),
          disabled: selectedRows.value.length === 0 || !hasPermission(PermCodes.Iam.User.STATUS),
        },
        // 批量解锁
        {
          key: 'unlock',
          label: $t('iam.user.action.batchUnlock'),
          disabled: selectedRows.value.length === 0 || !hasPermission(PermCodes.Iam.User.STATUS),
        },
        // 批量重置密码
        {
          key: 'resetPassword',
          label: $t('iam.user.action.batchResetPassword'),
          disabled: selectedRows.value.length === 0 || !hasPermission(PermCodes.Iam.User.RESET_PASSWORD),
        },
      ],
      onClick: ({ key }: { key: string }) => {
        const userIds = selectedRows.value.map((row) => row.id!);
        switch (key) {
          case 'ban': {
            handleBan(userIds);

            break;
          }
          case 'resetPassword': {
            handleResetPassword(userIds);

            break;
          }
          case 'unlock': {
            handleUnlock(userIds);

            break;
          }
          // No default
        }
      },
    };
  }

  /**
   * 分配角色
   */
  function handleAssignRole(row: any) {
    userRoleAssignRef.value?.show(row.id);
  }

  /**
   * 三方账号绑定
   */
  function handleSocialBind(row: any) {
    userSocialBindRef.value?.show(row.id, row.name);
  }

  /**
   * 封禁
   */
  function handleBan(userIds: string[]) {
    confirm({
      // 确认
      title: $t('common.confirm'),
      // 确认要封禁该用户吗？
      content: $t('iam.user.action.confirmBan'),
      // 确定
      okText: $t('common.okText'),
      // 取消
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        try {
          // 单条操作调用单条接口，批量操作调用批量接口
          await (userIds.length === 1 ? UserApi.ban(userIds[0]!) : UserApi.banBatch(userIds));
          // 成功
          message.success($t('common.success'));
          queryPage();
        } catch {
          // 失败
          message.error($t('common.failed'));
        }
      },
    });
  }

  /**
   * 解锁
   */
  function handleUnlock(userIds: string[]) {
    confirm({
      // 确认
      title: $t('common.confirm'),
      // 确认要解锁该用户吗？
      content: $t('iam.user.action.confirmUnlock'),
      // 确定
      okText: $t('common.okText'),
      // 取消
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        try {
          // 单条操作调用单条接口，批量操作调用批量接口
          await (userIds.length === 1 ? UserApi.unlock(userIds[0]!) : UserApi.unlockBatch(userIds));
          // 成功
          message.success($t('common.success'));
          queryPage();
        } catch {
          // 失败
          message.error($t('common.failed'));
        }
      },
    });
  }

  /**
   * 重置密码
   */
  function handleResetPassword(userIds: string[]) {
    userResetPasswordRef.value?.show(userIds);
  }

  // 删除确认弹窗(输入用户姓名确认, 与主体侧删除用户同款强确认强度)
  const deleteTarget = ref<any>({});
  const deleteOpen = ref(false);
  const deleteConfirmName = ref('');
  const deleteSubmitting = ref(false);

  /**
   * 打开删除确认弹窗(注销式删除, 输入姓名一致才可执行)
   *
   * 通用入口仅可删无主体挂靠的游离用户; 挂靠商户的用户由后端拒绝,
   * 接口报错文案会引导去对应商户的用户管理操作。
   */
  function handleDelete(row: any) {
    deleteTarget.value = row;
    deleteConfirmName.value = '';
    deleteOpen.value = true;
  }

  /**
   * 提交删除用户(注销+脱敏+踢线, 成功后刷新列表)
   */
  function handleDeleteSubmit() {
    deleteSubmitting.value = true;
    UserApi.delete(deleteTarget.value.id)
      .then(() => {
        message.success($t('common.deleteSuccess'));
        deleteOpen.value = false;
        queryPage();
      })
      .finally(() => {
        deleteSubmitting.value = false;
      });
  }

  /**
   * 获取状态颜色
   */
  function getStatusColor(status: string) {
    const colorMap: Record<string, string> = {
      normal: 'green',
      lock: 'orange',
      ban: 'red',
    };
    return colorMap[status] || 'default';
  }

  /**
   * 获取状态标签
   */
  function getStatusLabel(status: string) {
    const labelMap: Record<string, string> = {
      // 正常
      normal: $t('iam.user.status.normal'),
      // 锁定
      lock: $t('iam.user.status.lock'),
      // 封禁
      ban: $t('iam.user.status.ban'),
    };
    return labelMap[status] || status;
  }
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <a-tabs v-model:active-key="activeTab" size="small" class="user-list-tabs" @change="handleTabChange">
        <a-tab-pane v-for="tab in tabItems" :key="tab.key">
          <template #tab>
            <!-- 标签名来自后端终端主数据(已按当前语言) -->
            <span>{{ tab.label }}</span>
          </template>
        </a-tab-pane>
      </a-tabs>

      <!-- 查询表单 -->
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <!-- 新增 -->
              <a-button
                v-if="showAddButton && hasPermission(PermCodes.Iam.User.MANAGE)"
                type="primary"
                @click="handleAdd"
              >
                {{ $t('common.add') }}
              </a-button>
              <a-dropdown
                v-if="hasAnyPermission([PermCodes.Iam.User.STATUS, PermCodes.Iam.User.RESET_PASSWORD])"
                :menu="getBatchActionMenu()"
              >
                <!-- 操作 -->
                <a-button>
                  {{ $t('common.operation') }}
                  <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                </a-button>
              </a-dropdown>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table
          ref="xTable"
          :row-config="{ keyField: 'id' }"
          :data="pagination.records"
          :loading="loading"
          @checkbox-change="handleCheckboxChange"
          @checkbox-all="handleCheckboxChange"
        >
          <vxe-column type="checkbox" width="60" />
          <!-- 姓名 -->
          <vxe-column field="name" :title="$t('iam.user.field.name')" min-width="120" />
          <!-- 身份(内置超管金色标签; 普通用户蓝色角色标签) -->
          <vxe-column field="administrator" :title="$t('iam.user.field.identity')" width="110" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.administrator" color="gold">{{ $t('iam.user.field.superAdmin') }}</a-tag>
              <a-tag v-else-if="row.roleName" color="blue">{{ getRoleDisplay(row) }}</a-tag>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 账号 -->
          <vxe-column field="account" :title="$t('iam.user.field.account')" min-width="120" />
          <!-- 手机号 -->
          <vxe-column field="phone" :title="$t('iam.user.field.phone')" min-width="120">
            <template #default="{ row }">
              {{ row.phone || $t('common.none') }}
            </template>
          </vxe-column>
          <!-- 邮箱 -->
          <vxe-column field="email" :title="$t('iam.user.field.email')" min-width="150">
            <template #default="{ row }">
              {{ row.email || $t('common.none') }}
            </template>
          </vxe-column>
          <!-- 状态 -->
          <vxe-column field="status" :title="$t('iam.user.field.status')" min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="getStatusColor(row.status)">
                {{ getStatusLabel(row.status) }}
              </a-tag>
            </template>
          </vxe-column>
          <!-- 密码到期时间 -->
          <vxe-column
            field="passwordExpireTime"
            :title="$t('iam.user.field.passwordExpireTime')"
            min-width="160"
            formatter="formatDateTime"
          >
            <template #default="{ row }">
              {{ formatDateTime(row.passwordExpireTime) || $t('common.none') }}
            </template>
          </vxe-column>
          <!-- 初始密码标记 -->
          <vxe-column
            field="initialPassword"
            :title="$t('iam.user.field.initialPassword')"
            min-width="100"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.initialPassword" color="orange">{{ $t('common.yes') }}</a-tag>
              <span v-else>{{ $t('common.no') }}</span>
            </template>
          </vxe-column>
          <!-- 创建时间 -->
          <vxe-column field="createTime" :title="$t('common.createTime')" min-width="160" formatter="formatDateTime" />
          <!-- 操作 -->
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <!-- 查看 -->
                <a-button
                  v-if="hasPermission(PermCodes.Iam.User.VIEW)"
                  type="link"
                  size="small"
                  @click="handleView(row)"
                >
                  {{ $t('common.view') }}
                </a-button>
                <!-- 编辑(非运营端用户/内置超管不可编辑, 后端同拦) -->
                <a-button
                  v-if="hasPermission(PermCodes.Iam.User.MANAGE)"
                  type="link"
                  size="small"
                  :disabled="!isAdminClient || !!row.administrator"
                  @click="handleEdit(row)"
                >
                  {{ $t('common.edit') }}
                </a-button>
                <!-- 更多(0 项时不渲染空下拉) -->
                <a-dropdown v-if="getActionMenu(row).items?.length" :menu="getActionMenu(row)">
                  <a-button type="link" size="small">
                    {{ $t('common.more') }}
                    <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                  </a-button>
                </a-dropdown>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pages.current"
          :page-size="pages.size"
          :total="pagination.total"
          @page-change="handleTableChange"
        />
      </a-card>
    </div>

    <UserAdd ref="userAddRef" @ok="queryPage" />
    <UserEdit ref="userEditRef" @ok="queryPage" />
    <UserInfo ref="userInfoRef" />
    <ResetPasswordModal
      ref="userResetPasswordRef"
      :restart-password="UserApi.restartPassword"
      :restart-password-batch="UserApi.restartPasswordBatch"
      @ok="queryPage"
    />
    <UserRoleAssign ref="userRoleAssignRef" @ok="queryPage" />
    <UserSocialBind ref="userSocialBindRef" :can-unbind="hasPermission(PermCodes.Iam.User.MANAGE)" />

    <!-- 删除确认: 输入用户姓名才可执行(强确认, 与主体侧删除用户同款范式) -->
    <a-modal
      v-model:open="deleteOpen"
      :title="$t('iam.user.deleteModal.title')"
      :confirm-loading="deleteSubmitting"
      :ok-text="$t('iam.user.deleteModal.okText')"
      :cancel-text="$t('common.cancelText')"
      :ok-button-props="{ danger: true, disabled: deleteConfirmName !== deleteTarget.name }"
      @cancel="deleteOpen = false"
      @ok="handleDeleteSubmit"
    >
      <div class="space-y-3">
        <a-alert
          type="error"
          show-icon
          :message="$t('iam.user.deleteModal.alertTitle')"
          :description="$t('iam.user.deleteModal.alertDesc')"
        />
        <div>
          {{ $t('iam.user.deleteModal.inputTip', { name: deleteTarget.name }) }}
        </div>
        <a-input
          v-model:value="deleteConfirmName"
          :placeholder="$t('iam.user.deleteModal.placeholder')"
          allow-clear
          @press-enter="deleteConfirmName === deleteTarget.name && !deleteSubmitting && handleDeleteSubmit()"
        />
      </div>
    </a-modal>
  </div>
</template>

<style scoped>
  .user-list-tabs {
    margin-bottom: 8px;
  }

  .user-list-tabs :deep(.ant-tabs-nav) {
    margin-bottom: 0;
  }

  .user-list-tabs :deep(.ant-tabs-tab) {
    padding: 8px 12px;
  }
</style>
