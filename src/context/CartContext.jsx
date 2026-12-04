/*
  TIP: This is a React Context — it's how we share "cart state" across
  the entire app without passing props down through every single component.
  Think of it like a global variable that React tracks, so when you add
  something to the bag on the product page, the navbar badge updates
  automatically, the drawer shows the item, and everything stays in sync.

  To use it anywhere:
    import { useCart } from '../context/CartContext';
    const { cartItems, addToBag, cartCount } = useCart();
*/
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../utils/toast';
import { getProducts, normalizeProduct } from '../api';

const CartContext = createContext(null);

/* -----------------------------------------------------------
   TIP — THE BAG IS REMEMBERED. It used to live in memory only, so a reload (or closing the tab) emptied
   it, while the wishlist survived because the wishlist saved itself to the browser. The bag now does
   the same, under the key below. It is saved in localStorage (not sessionStorage) so it also survives
   closing the site and coming back later, like any online shop.
----------------------------------------------------------- */
const BAG_KEY = 'laras-bag';

function readSavedBag() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BAG_KEY));
    if (!Array.isArray(parsed)) return [];
    // keep only well-formed lines, so a damaged value can never crash the page
    return parsed.filter(
      (line) => line && line.id && line.product && line.product.id && Number(line.quantity) >= 1
    );
  } catch {
    return [];
  }
}

/* -----------------------------------------------------------
   CartProvider wraps your app (in main.jsx) and provides the
   cart state to every component inside it.
----------------------------------------------------------- */
export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(readSavedBag);

  // save every change (and pick up changes made in another open tab of the same site)
  const lastSaved = useRef(null);
  const itemsRef = useRef(cartItems);
  itemsRef.current = cartItems;
  useEffect(() => {
    const json = JSON.stringify(cartItems);
    lastSaved.current = json;
    try {
      localStorage.setItem(BAG_KEY, json);
    } catch {
      /* storage full or blocked — the bag still works for this visit */
    }
  }, [cartItems]);
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== BAG_KEY || e.newValue === lastSaved.current) return;
      setCartItems(readSavedBag());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  /* TIP — KEEP SAVED ITEMS HONEST. A saved bag holds a copy of each product from when it was added, so
     the price or photo could be out of date by the time the person comes back (or a piece may have been
     removed). Once, when the site opens, refresh each line from the live product list. If the server
     can't be reached we change nothing — we never throw away someone's bag because of a bad connection.
     (The server always works out the real price again at payment, so this is about what they SEE.) */
  useEffect(() => {
    if (!cartItems.length) return undefined;
    let cancelled = false;
    getProducts()
      .then((list) => {
        if (cancelled || !Array.isArray(list) || !list.length) return;
        const live = new Map(list.map((raw) => normalizeProduct(raw)).map((p) => [p.id, p]));
        // counted up front (not inside the state updater, which React may run later)
        const removed = itemsRef.current.filter((line) => !live.has(line.product.id)).length;
        setCartItems((items) =>
          items
            .filter((line) => live.has(line.product.id))
            .map((line) => ({ ...line, product: live.get(line.product.id) }))
        );
        if (removed) {
          toast.info(
            removed === 1
              ? 'An item in your bag is no longer available and was removed'
              : 'Some items in your bag are no longer available and were removed',
            { duration: 4000 }
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // TIP: the Bag Drawer (BagDrawer.jsx) is mounted once at the app
  // root (see App.jsx) and controlled from here, so "Add to Bag"
  // anywhere in the app — ProductDetail, ProductCard's quick-add
  // icon, etc. — can open it just by calling openBag(), the same
  // way they already call addToBag(). The header bag ICON in
  // Navbar.jsx is intentionally separate: it navigates straight to
  // the full /bag page, it does NOT open this drawer.
  const [isBagOpen, setIsBagOpen] = useState(false);
  const openBag = () => setIsBagOpen(true);
  const closeBag = () => setIsBagOpen(false);

  /* TIP: addToBag creates a unique ID from the product + all
     selected options. If the exact same variant already exists
     in the cart, it just bumps the quantity instead of adding
     a duplicate row. This is how "add the same thing twice"
     becomes "quantity: 2" instead of two separate cart items. */
  const addToBag = (product, selectedColor, selectedShade, selectedSize) => {
    const id = `${product.id}-${selectedColor}-${selectedShade}-${selectedSize}`;
    setCartItems((items) => {
      const existing = items.find((item) => item.id === id);
      if (existing) {
        return items.map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...items,
        {
          product,
          quantity: 1,
          selectedColor,
          selectedShade,
          selectedSize,
          id,
        },
      ];
    });
    // TIP: the pop-up notification (see utils/toast.js). Called here, outside setCartItems,
    // so it fires once per click.
    toast.success(`${product.name ? `${product.name} added` : 'Added'} to bag`, { duration: 2500 });
  };

  // TIP: pass { silent: true } when something else already tells the user what happened
  // (e.g. "Move to wishlist" shows its own message).
  const removeFromBag = (itemId, { silent = false } = {}) => {
    setCartItems((items) => items.filter((item) => item.id !== itemId));
    if (!silent) toast.info('Removed from bag', { duration: 2500 });
  };

  /* TIP: Math.max(1, qty) ensures quantity never drops below 1
     when the user clicks minus. To actually remove an item,
     they use the trash button which calls removeFromBag instead. */
  const updateQuantity = (itemId, qty) =>
    setCartItems((items) =>
      items.map((item) =>
        item.id === itemId
          ? { ...item, quantity: Math.max(1, qty) }
          : item
      )
    );

  /* TIP: change the size of ONE bag line. The line's id includes its size, so the id changes too.
     If the bag already has the same outfit in the new size, the two lines merge (quantities add up)
     instead of showing the same outfit twice. */
  const updateSize = (itemId, newSize) =>
    setCartItems((items) => {
      const target = items.find((item) => item.id === itemId);
      if (!target || !newSize || target.selectedSize === newSize) return items;
      const newId = `${target.product.id}-${target.selectedColor}-${target.selectedShade}-${newSize}`;
      const clash = items.find((item) => item.id === newId);
      if (clash) {
        return items
          .filter((item) => item.id !== itemId)
          .map((item) => (item.id === newId ? { ...item, quantity: item.quantity + target.quantity } : item));
      }
      return items.map((item) => (item.id === itemId ? { ...item, id: newId, selectedSize: newSize } : item));
    });

  const clearCart = () => setCartItems([]);

  /* TIP: useMemo makes sure these derived values only recompute
     when cartItems actually changes — not on every render.
     cartCount = total number of items (for the badge).
     cartTotal = sum of (price × quantity) for every item. */
  const value = useMemo(
    () => ({
      cartItems,
      addToBag,
      removeFromBag,
      updateQuantity,
      updateSize,
      clearCart,
      isBagOpen,
      openBag,
      closeBag,
      cartCount: cartItems.reduce((total, item) => total + item.quantity, 0),
      cartTotal: cartItems.reduce(
        (total, item) => total + item.product.price * item.quantity,
        0
      ),
    }),
    [cartItems, isBagOpen]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/* -----------------------------------------------------------
   useCart is the hook you import in any component that needs
   cart access. It throws if you forget to wrap the app in
   CartProvider — that error saves you from hours of debugging
   "why is my cart null?"
----------------------------------------------------------- */
export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}