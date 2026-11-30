import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const cardFocus =
  'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-stone-900';

function ProductImage({ src, alt, className }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  return src && !failed ? (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  ) : (
    <div
      className="grid aspect-[4/3] w-full place-items-center bg-stone-100 text-[11px] uppercase tracking-widest text-stone-400"
      role="img"
      aria-label={alt}
    >
      Chưa có ảnh
    </div>
  );
}

export function ProductCard({ product, headingLevel = 'h2' }) {
  const { outOfStock } = product;
  const href = `/products/${product.id}`;
  const Heading = headingLevel;

  return (
    <article className="group relative flex flex-col">
      <div className="relative overflow-hidden bg-stone-100">
        <Link
          to={href}
          aria-label={outOfStock ? `${product.name} (hết hàng)` : product.name}
          className={`block ${cardFocus}`}
        >
          <ProductImage
            src={product.image}
            alt={product.name}
            className={`aspect-[4/3] w-full object-cover transition duration-500 ${
              outOfStock
                ? 'grayscale-[80%] blur-[var(--product-image-muted-blur)] opacity-60 group-hover:opacity-75'
                : 'group-hover:scale-105'
            }`}
          />
        </Link>

        {outOfStock && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-white/90 py-2.5 backdrop-blur-sm">
            <span className="size-1.5 rounded-full bg-orange-700" aria-hidden="true" />
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-900 sm:text-[11px]">
              Tạm hết hàng
            </span>
          </div>
        )}

        {product.isNew && !outOfStock && (
          <div className="pointer-events-none absolute left-2 top-2">
            <span className="bg-stone-900 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
              Mới
            </span>
          </div>
        )}
      </div>

      <Link to={href} className={`mt-4 flex flex-col ${cardFocus}`}>
        {(product.categoryName || product.roomName) && (
          <span className="text-[11px] text-stone-500">
            {[product.categoryName, product.roomName].filter(Boolean).join(' · ')}
          </span>
        )}
        <Heading
          className={`mt-1 line-clamp-2 text-[14px] font-semibold group-hover:underline ${
            outOfStock ? 'text-stone-500' : 'text-stone-900'
          }`}
        >
          {product.name}
        </Heading>
        <div className="mt-2 flex items-baseline gap-2">
          <p className={`text-[13px] font-bold ${outOfStock ? 'text-stone-500' : 'text-stone-900'}`}>
            {product.price === null || product.price === undefined || Number.isNaN(Number(product.price))
              ? 'Liên hệ'
              : `${Number(product.price).toLocaleString('vi-VN')} ₫`}
          </p>
          {product.oldPrice && Number(product.oldPrice) > Number(product.price) && (
            <p className="text-[11px] text-stone-400 line-through">
              {Number(product.oldPrice).toLocaleString('vi-VN')} ₫
            </p>
          )}
        </div>
      </Link>
    </article>
  );
}
