import React, { useEffect, useState } from 'react';

/** Chỉ hiển thị ảnh do BE (auth) phục vụ; giá trị cũ dạng URL tự nhập thì bỏ qua, dùng chữ cái đầu. */
const AVATAR_PATH_PREFIX = '/api/v1/user/';

/** Ảnh đại diện của user; chưa có ảnh (hoặc ảnh lỗi) → chữ cái đầu của biệt danh / tên đăng nhập. */
export function UserAvatar({ user, className = 'user-avatar' }) {
  const src = typeof user?.avatar === 'string' && user.avatar.startsWith(AVATAR_PATH_PREFIX) ? user.avatar : null;
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (src && !broken) {
    return <img className={`${className} user-avatar-img`} src={src} alt="" onError={() => setBroken(true)} />;
  }
  return (
    <div className={className} aria-hidden="true">
      {(user?.nickName || user?.userName || 'U').charAt(0).toUpperCase()}
    </div>
  );
}
