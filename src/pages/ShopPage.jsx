import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { CATEGORIES } from '../data/products';
import { getCachedProducts, getCategories, getProducts, normalizeProduct } from '../api';
import ProductGrid from '../components/ProductGrid';
import InlineLoader from '../components/InlineLoader';
import Footer from '../components/Footer';
import BrandedLoader from '../components/BrandedLoader';
import { shouldShowSplash } from '../utils/splashOnce';

const formatLabel = (slug) =>
  slug
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');

const PAGE_SIZE = 9;

export default function ShopPage() {
  const [showSplash] = useState(() => shouldShowSplash('/shop'));
  const [activeCategory, setActiveCategory] = useState('all');
  // TIP: start from the copy of the products saved on the last visit (see getCachedProducts in api.js), so
  // returning visitors see the grid at once instead of a loading screen; the fresh list replaces it.
  const [savedList] = useState(() => getCachedProducts());
  const [products, setProducts] = useState(() => (savedList ? savedList.map((p) => normalizeProduct(p)) : []));
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(!savedList);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  // TIP: categories Lara adds in the admin show up here after the built-in ones.
  const [extraCategories, setExtraCategories] = useState([]);
  // TIP: slugs the server says still exist. null until loaded (then every built-in tab shows, as before).
  // Lara can delete categories in the admin, and a deleted one disappears from these tabs.
  const [liveSlugs, setLiveSlugs] = useState(null);

  useEffect(() => {
    getCategories()
      .then((list) => {
        setExtraCategories(list.filter((c) => c.custom).map((c) => c.slug));
        setLiveSlugs(new Set(list.map((c) => c.slug)));
      })
      .catch(() => {}); // if this fails the built-in filters still work
  }, []);

  useEffect(() => {
    setError(null);
    // only show the loading state when there is nothing on screen yet (a saved copy counts as something)
    if (!(savedList && activeCategory === 'all')) setLoading(true);
    setVisibleCount(PAGE_SIZE);

    getProducts(activeCategory)
      .then((data) => setProducts(data.map(normalizeProduct)))
      .catch(() =>
        setError(
          'Could not load products — check your connection and try again.'
        )
      )
      .finally(() => setLoading(false));
  }, [activeCategory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return products;

    return products.filter((p) =>
      p.name?.toLowerCase().includes(q)
    );
  }, [products, search]);

  const visibleProducts = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  return (
    <>
      <section className="bg-[#FAFAFA] pt-0 md:pt-10">
        {/* =========================================================
            MOBILE SHOP HEADER
            Figma: 375px frame / 16px horizontal padding
        ========================================================== */}
        <div className="px-4 md:px-8 lg:px-[15.83%]">

          {/* Header / intro */}
          <div className="flex flex-col gap-5 pt-5 md:flex-row md:items-start md:justify-between md:gap-4 md:pt-0">

            {/* Title + description */}
            <div className="flex flex-col gap-8 md:order-1 md:gap-2">
              <div>
                <h1 className="text-[1.5rem] font-bold leading-[2rem] tracking-[-0.48px] text-[#564345] md:text-[2.25rem] md:leading-[1.05] md:tracking-[-2%]">
                  SHOP LARA'S CROCHET
                </h1>

                {/* TIP: client review asked for this supporting line to be
                    bigger — bumped from 14px/18px (mobile/desktop) to
                    16px/20px. */}
                <p className="mt-0 text-base leading-[1.375rem] text-[#564345] md:mt-2 md:text-xl">
                  Shop the latest pieces and must-haves from Lara's Crochet
                </p>
              </div>

              {/* Breadcrumb */}
              <p className="md:mt-8 text-[0.875rem] leading-[1.25rem] text-[#564345]">
                <Link
                  to="/"
                  className="hover:text-[var(--ink)]"
                >
                  Home
                </Link>

                <span className="mx-1">/</span>

                <span>Shop</span>
              </p>
            </div>

            {/* Search */}
            <label className="relative order-first block w-full md:order-2 md:w-161.5">
              <span className="sr-only">
                Search products
              </span>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="
                  h-[2.75rem]
                  w-full
                  rounded-[1.25rem]
                  border
                  border-[#D4D4D4]
                  bg-[#F5F5F5]
                  py-2.5
                  pl-[3rem]
                  pr-4
                  text-[1rem]
                  leading-[1.5rem]
                  text-[#404040]
                  outline-none
                  shadow-[0_0_1px_rgba(0,0,0,0.25)]
                  placeholder:text-[#737373]
                  focus-visible:border-[#412B2D]

                  md:rounded-md
                  md:border-[var(--line)]
                  md:bg-white
                  md:pl-4
                  md:shadow-none
                "
              />

              <Search
                size={20}
                strokeWidth={1.5}
                className="
                  pointer-events-none
                  absolute
                  left-[1rem]
                  top-1/2
                  -translate-y-1/2
                  text-[#737373]
                  md:left-auto
                  md:right-3.5
                "
              />
            </label>
          </div>

          {/* =========================================================
              CATEGORY FILTERS

              Mobile Figma:
              343px wide
              wraps
              20px gaps
        ========================================================== */}
          <div className="mt-5 flex w-full flex-wrap gap-[1.25rem] md:mt-6 md:gap-5 md:mb-20">
            {[...CATEGORIES.filter((c) => !liveSlugs || liveSlugs.has(c)), ...extraCategories].map((cat) => {
              const active = activeCategory === cat;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setActiveCategory(active ? 'all' : cat)
                  }
                  className={`
                    h-[1.625rem]
                    shrink-0
                    border
                    px-[0.625rem]
                    py-[0.25rem]
                    text-[0.75rem]
                    font-normal
                    leading-[1.125rem]
                    uppercase
                    tracking-normal
                    transition-colors

                    ${
                      active
                        ? 'border-[#412B2D] bg-[#412B2D] text-[#FFFCFC]'
                        : 'border-[#D4D4D4] bg-transparent text-[#404040]'
                    }

                    md:h-auto
                    md:px-4
                    md:py-2
                    md:text-xs
                    md:font-semibold
                    md:tracking-wide
                  `}
                >
                  {formatLabel(cat)}
                </button>
              );
            })}
          </div>
        </div>

        {/* =========================================================
            PRODUCTS
        ========================================================== */}
        {loading ? (
          showSplash ? (
            <BrandedLoader />
          ) : (
            <InlineLoader text="Loading products…" />
          )
        ) : error ? (
          <p className="px-4 py-14 text-center text-sm text-[var(--muted)] md:px-8 lg:px-[15.83%]">
            {error}
          </p>
        ) : (
          <>
            <ProductGrid
              products={visibleProducts}
              columns={3}
            />

            {hasMore && (
              <div className="flex justify-center px-4 py-10 md:py-14">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((n) => n + PAGE_SIZE)
                  }
                  className="
                    flex
                    items-center
                    justify-center
                    h-[2.625rem]
                    w-full
                    bg-[#412B2D]
                    px-8
                    text-[0.875rem]
                    font-bold
                    leading-none
                    uppercase
                    text-[#FFFCFC]
                    transition-colors
                    hover:bg-[var(--maroon)]
                    cursor-pointer

                    md:h-[2.75rem]
                    md:w-auto
                    md:px-12
                    md:text-sm
                    md:tracking-wide

                    lg:h-[2.875rem]
                    lg:w-[20rem]
                    lg:px-6
                    whitespace-nowrap
                    lg:text-base
                    lg:tracking-normal
                  "
                >
                  View More Products
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <Footer />
    </>
  );
}